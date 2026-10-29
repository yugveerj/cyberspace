# Point System Tracker for CyberSpace

ACTIVITY_POINTS = {
    "certification": 8,
    "networking_event": 4,
    "job_fair": 5,
    "internship": 10,
    "hackathon": 7,
    "workshop": 3,
}


def calculate_total_points(activities):
    """Calculate points earned from completed activities."""
    total = 0

    for activity in activities:
        if activity["completed"]:
            total += activity["points"]

    return total


def add_activity(student, activity_type, completed=False):
    """Add an activity to a student's activity list."""
    if activity_type not in ACTIVITY_POINTS:
        raise ValueError("Invalid activity type.")

    activity = {
        "type": activity_type,
        "points": ACTIVITY_POINTS[activity_type],
        "completed": completed,
    }

    student["activities"].append(activity)