from flask import Flask, jsonify, request
from flask_cors import CORS
from datetime import datetime
import sqlite3
import os
import requests

app = Flask(__name__)
CORS(app)

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
DATABASE = os.path.join(BASE_DIR, "database.db")

OLLAMA_URL = "http://localhost:11434/api/chat"
OLLAMA_MODEL = "llama3.2:3b"


# DATABASE CONNECTION

def get_db_connection():
    conn = sqlite3.connect(DATABASE)
    conn.row_factory = sqlite3.Row
    return conn


# INITIALIZE DATABASE

def initialize_database():
    conn = get_db_connection()

    conn.execute("""
        CREATE TABLE IF NOT EXISTS tickets (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            title TEXT NOT NULL,
            category TEXT NOT NULL,
            priority TEXT NOT NULL,
            description TEXT NOT NULL,
            status TEXT DEFAULT 'Open',
            assigned_to TEXT,
            created_at TEXT
        )
    """)

    conn.commit()
    conn.close()


# HOME

@app.route("/")
def home():
    return jsonify({
        "message": "IT Helpdesk Assistant Backend is Running!",
        "status": "Success"
    })


# HEALTH CHECK

@app.route("/api/health")
def health():
    return jsonify({
        "status": "OK",
        "application": "IT Helpdesk Assistant"
    })


# CREATE TICKET

@app.route("/api/tickets", methods=["POST"])
def create_ticket():

    data = request.get_json(silent=True) or {}

    title = data.get("title", "").strip()
    category = data.get("category", "").strip()
    priority = data.get("priority", "").strip()
    description = data.get("description", "").strip()

    if not all([title, category, priority, description]):
        return jsonify({"error": "All fields are required"}), 400

    conn = get_db_connection()

    cursor = conn.execute("""
        INSERT INTO tickets
        (title, category, priority, description,
         status, assigned_to, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?)
    """, (
        title, category, priority, description,
        "Open", None, datetime.now().isoformat()
    ))

    ticket_id = cursor.lastrowid
    conn.commit()

    ticket = conn.execute(
        "SELECT * FROM tickets WHERE id = ?", (ticket_id,)
    ).fetchone()

    conn.close()

    return jsonify({
        "message": "Ticket created successfully",
        "ticket": dict(ticket)
    }), 201


# GET ALL TICKETS

@app.route("/api/tickets", methods=["GET"])
def get_tickets():

    conn = get_db_connection()

    tickets = conn.execute(
        "SELECT * FROM tickets ORDER BY id DESC"
    ).fetchall()

    conn.close()

    return jsonify([dict(ticket) for ticket in tickets])


# ASSIGN TICKET

@app.route("/api/tickets/<int:ticket_id>/assign", methods=["PUT"])
def assign_ticket(ticket_id):

    data = request.get_json(silent=True) or {}
    assigned_to = data.get("assigned_to", "").strip()

    if not assigned_to:
        return jsonify({
            "error": "Support person name is required"
        }), 400

    conn = get_db_connection()

    cursor = conn.execute("""
        UPDATE tickets
        SET assigned_to = ?
        WHERE id = ?
    """, (assigned_to, ticket_id))

    conn.commit()

    if cursor.rowcount == 0:
        conn.close()
        return jsonify({"error": "Ticket not found"}), 404

    ticket = conn.execute(
        "SELECT * FROM tickets WHERE id = ?", (ticket_id,)
    ).fetchone()

    conn.close()

    return jsonify({
        "message": "Ticket assigned successfully",
        "ticket": dict(ticket)
    }), 200


# UPDATE TICKET STATUS

@app.route("/api/tickets/<int:ticket_id>/status", methods=["PUT"])
def update_ticket_status(ticket_id):

    data = request.get_json(silent=True) or {}
    new_status = data.get("status", "").strip()

    allowed_status = ["Open", "In Progress", "Resolved"]

    if new_status not in allowed_status:
        return jsonify({"error": "Invalid status"}), 400

    conn = get_db_connection()

    cursor = conn.execute("""
        UPDATE tickets
        SET status = ?
        WHERE id = ?
    """, (new_status, ticket_id))

    conn.commit()

    if cursor.rowcount == 0:
        conn.close()
        return jsonify({"error": "Ticket not found"}), 404

    ticket = conn.execute(
        "SELECT * FROM tickets WHERE id = ?", (ticket_id,)
    ).fetchone()

    conn.close()

    return jsonify({
        "message": "Ticket status updated successfully",
        "ticket": dict(ticket)
    }), 200


# OLLAMA AI CHAT ASSISTANT

@app.route("/api/ai/chat", methods=["POST"])
def ai_chat():

    data = request.get_json(silent=True) or {}
    message = data.get("message", "")

    if not isinstance(message, str) or not message.strip():
        return jsonify({
            "error": "Please enter a valid message."
        }), 400

    messages = [
        {
            "role": "system",
            "content": """
            You are an intelligent IT Helpdesk Assistant.

            Help users with:
            1. Laptop and computer problems.
            2. WiFi and network issues.
            3. Software installation problems.
            4. Printer problems.
            5. Login and password issues.
            6. Hardware and software troubleshooting.

            Give simple, friendly, step-by-step solutions.
            Avoid complicated technical terms.
            Recommend contacting IT Support for serious issues.
            """
        },
        {
            "role": "user",
            "content": message
        }
    ]

    try:

        response = requests.post(
            OLLAMA_URL,
            json={
                "model": OLLAMA_MODEL,
                "messages": messages,
                "stream": False
            },
            timeout=180
        )

        response.raise_for_status()

        result = response.json()
        reply = result.get("message", {}).get("content", "").strip()

        if not reply:
            return jsonify({
                "error": "Ollama returned an empty response."
            }), 502

        return jsonify({
            "reply": reply
        }), 200

    except requests.exceptions.Timeout:

        return jsonify({
            "error": "AI response timed out. Please try again."
        }), 504

    except requests.exceptions.ConnectionError:

        return jsonify({
            "error": "Cannot connect to Ollama. Please make sure Ollama is running."
        }), 502

    except requests.exceptions.RequestException as error:

        print("Ollama API Error:", str(error))

        return jsonify({
            "error": "Unable to get a response from Ollama."
        }), 502

    except Exception as error:

        print("Unexpected AI Error:", str(error))

        return jsonify({
            "error": "Unexpected AI service error."
        }), 500


# RUN APPLICATION

if __name__ == "__main__":

    initialize_database()

    print("SQLite Database Connected Successfully!")
    print("Ollama AI: Connected")
    print("Model:", OLLAMA_MODEL)

    app.run(
        host="127.0.0.1",
        port=5000,
        debug=True
    )
