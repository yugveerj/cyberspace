# CyberSpace

CyberSpace is a career-readiness web application for University of Arizona cybersecurity students. It will help students track their progress, identify skills to develop, showcase their work, and discover career opportunities.

This repository currently contains only the basic project structure. No application features are implemented, and no technology stack has been selected.

## Planned features

- **Point system:** Recognize career-readiness activities and achievements.
- **Leaderboard:** Display student progress and participation.
- **Skills gap tracker:** Identify skills to develop for career goals.
- **Portfolio builder:** Organize projects and accomplishments.
- **Opportunity hub:** Discover internships, jobs, and other opportunities.

## Project structure

```text
cyberspace/
├── frontend/      # Future web interface
├── backend/       # Future application services
├── database/      # Future schema and migrations
├── docs/          # Project documentation
├── tests/         # Future automated tests
├── .env.example   # Environment configuration template
├── .gitignore
└── README.md
```

Each project folder contains a `.gitkeep` placeholder so Git tracks it.

## Getting started

```bash
git clone https://github.com/yugveerj/cyberspace.git
cd cyberspace
```

There are no dependencies to install or application commands to run yet. When local configuration is needed, copy `.env.example` to `.env` and add the required values locally. `.env.example` currently contains guidance only.

## Data and secrets

Do not commit real student data, passwords, API keys, or other secrets. Use synthetic data for future examples and tests. Local `.env` files and common secret files are ignored by Git; keep `.env.example` free of real credentials.

## Next step

Agree on the initial MVP scope and select the frontend, backend, and database technologies before implementing features.
