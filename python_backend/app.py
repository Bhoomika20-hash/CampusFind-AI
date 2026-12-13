

import os
import psycopg2
from flask import Flask, jsonify

app = Flask(__name__)

# Required PostgreSQL tables - Python List
required_tables = ["users", "items", "claims"]

# Function to connect to PostgreSQL
def get_db_connection():
    database_url = os.environ.get("DATABASE_URL")

    if not database_url:
        raise ValueError("DATABASE_URL is missing")

    return psycopg2.connect(database_url)


@app.route("/")
def home():
    return jsonify({"message": "CampusFind Python API is running"})


@app.route("/db-check")
def check_database():
    connection = None

    try:
        connection = get_db_connection()
        cursor = connection.cursor()

        cursor.execute("""
            SELECT table_name
            FROM information_schema.tables
            WHERE table_schema = 'public'
            AND table_name = ANY(%s)
        """, (required_tables,))

        existing_tables = [row[0] for row in cursor.fetchall()]
        missing_tables = [
            table for table in required_tables
            if table not in existing_tables
        ]

        cursor.close()

        if missing_tables:
            return jsonify({
                "status": "incomplete",
                "existing_tables": existing_tables,
                "missing_tables": missing_tables
            }), 200

        return jsonify({
            "status": "success",
            "message": "PostgreSQL connected successfully",
            "tables": existing_tables
        }), 200

    except Exception as error:
        print("Database error:", error)
        return jsonify({
            "status": "error",
            "message": "Database connection failed"
        }), 500

    finally:
        if connection:
            connection.close()


if __name__ == "__main__":
    app.run(debug=True)
