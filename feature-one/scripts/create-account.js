import { parseArgs } from 'node:util';
import { createInterface } from 'node:readline/promises';
import { Writable } from 'node:stream';
import { getConfig } from '../src/config.js';
import { createPool,transaction } from '../src/db.js';
import { hashPassword,text,HttpError } from '../src/security.js';

const {values}=parseArgs({options:{cohort:{type:'string'},name:{type:'string'},email:{type:'string'},role:{type:'string'},alias:{type:'string'}}});
const cohort=text(values.cohort,'Cohort',1,120),name=text(values.name,'Name',1,120);
const email=text(values.email,'Email',3,254).toLowerCase(),alias=text(values.alias,'Alias',1,120);
if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new HttpError(400,'Provide a valid email address.');
if (!['student','instructor'].includes(values.role)) throw new HttpError(400,'Role must be student or instructor.');
if (!process.stdin.isTTY) throw new Error('Run this command in an interactive terminal to enter a password privately.');
let muted=false;
const output=new Writable({write(chunk,_encoding,callback){if(!muted) process.stdout.write(chunk); callback();}});
const input=createInterface({input:process.stdin,output,terminal:true});
async function hiddenQuestion(prompt) {process.stdout.write(prompt); muted=true; try{return await input.question('');}finally{muted=false; process.stdout.write('\n');}}
let password;
try {
  password=await hiddenQuestion('Password (12–256 characters; hidden): ');
  if (password.length<12 || password.length>256 || password!==password.trim()) throw new Error('Use 12–256 characters without leading or trailing spaces.');
  if (password!==await hiddenQuestion('Confirm password: ')) throw new Error('Passwords did not match.');
} finally {input.close();}
const pool=await createPool(getConfig());
try {
  const hash=await hashPassword(password); password=undefined;
  await transaction(pool,async client => {
    await client.query('SELECT pg_advisory_xact_lock(hashtext($1))',[`cohort:${cohort}`]);
    let result=await client.query('SELECT id FROM cohorts WHERE name=$1 ORDER BY created_at LIMIT 1',[cohort]);
    if (!result.rowCount) result=await client.query('INSERT INTO cohorts (name) VALUES ($1) RETURNING id',[cohort]);
    await client.query('INSERT INTO users (cohort_id,name,email,password_hash,role,leaderboard_alias) VALUES ($1,$2,$3,$4,$5,$6)',[result.rows[0].id,name,email,hash,values.role,alias]);
  });
  console.log(`Created ${values.role} account for ${name} in ${cohort}.`);
} catch(error) {
  if(error.code==='23505') throw new Error('That email or cohort alias is already registered.');
  throw error;
} finally {await pool.end();}
