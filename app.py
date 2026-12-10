from flask import Flask, render_template, request, jsonify
import sqlite3, re, os
from datetime import datetime, timedelta
from pathlib import Path

BASE = Path(__file__).resolve().parent
DB = BASE / "mailbot.db"
app = Flask(__name__)

def db():
    con = sqlite3.connect(DB)
    con.row_factory = sqlite3.Row
    return con

def classify(subject, body, sender=""):
    text = f"{subject} {body} {sender}".lower()
    # OTP is handled as a special subcategory inside OTHERS.
    if re.search(r'\b(otp|one[- ]time password|verification code|security code)\b', text):
        return "OTHERS", True
    if re.search(r'\b(urgent|immediately|action required|deadline|due today|interview|exam|payment failed)\b', text):
        return "IMPORTANT", False
    if re.search(r'\b(meeting|assignment|project|registration|schedule|reminder|invoice|application)\b', text):
        return "MEDIUM", False
    if re.search(r'\b(newsletter|sale|offer|promotion|weekly update|unsubscribe)\b', text):
        return "LOW", False
    return "OTHERS", False

def extract_otp(text):
    patterns = [
        r'\b(?:OTP|code|password)\D{0,18}(\d{4,8})\b',
        r'\b(\d{4,8})\b'
    ]
    for pattern in patterns:
        match = re.search(pattern, text, re.I)
        if match:
            return match.group(1)
    return ""

def summarize(subject, body):
    clean = re.sub(r'\s+', ' ', body).strip()
    sentences = re.split(r'(?<=[.!?])\s+', clean)
    if not clean:
        return "No message content available."
    # Lightweight offline extractive summary; does not send email text to a cloud service.
    summary = " ".join(sentences[:2])
    if len(summary) > 340:
        summary = summary[:337].rsplit(" ", 1)[0] + "..."
    return summary or clean[:240]

def init_db():
    with db() as con:
        con.execute("""CREATE TABLE IF NOT EXISTS emails (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            sender TEXT NOT NULL, subject TEXT NOT NULL, body TEXT NOT NULL,
            category TEXT NOT NULL, is_otp INTEGER DEFAULT 0, otp_code TEXT DEFAULT '',
            summary TEXT DEFAULT '', received_at TEXT NOT NULL, delete_after TEXT
        )""")
        count = con.execute("SELECT COUNT(*) FROM emails").fetchone()[0]
        if count == 0:
            samples = [
                ("Placement Cell","Interview schedule – action required","Your interview is scheduled for Friday. Please confirm your availability before tomorrow. Bring your resume and college ID."),
                ("Project Team","Project meeting reminder","We have a project meeting tomorrow at 10 AM to review the prototype and divide the remaining tasks."),
                ("Tech Newsletter","Your weekly technology update","Here are this week's technology stories, product launches and community announcements. Unsubscribe if you no longer wish to receive this newsletter."),
                ("Campus Portal","Your verification OTP","Your OTP is 482913. This verification code is valid for 10 minutes. Do not share it with anyone."),
                ("Unknown Sender","Hello","Just checking in. Please let me know when you are available.")
            ]
            for sender, subject, body in samples:
                cat, is_otp = classify(subject, body, sender)
                otp = extract_otp(body) if is_otp else ""
                received = datetime.now()
                delete_after = (received + timedelta(hours=24)).isoformat() if is_otp else None
                con.execute("""INSERT INTO emails
                    (sender,subject,body,category,is_otp,otp_code,summary,received_at,delete_after)
                    VALUES (?,?,?,?,?,?,?,?,?)""",
                    (sender,subject,body,cat,int(is_otp),otp,summarize(subject,body),received.isoformat(),delete_after))

def cleanup_expired_otps():
    with db() as con:
        con.execute("DELETE FROM emails WHERE is_otp=1 AND delete_after IS NOT NULL AND delete_after <= ?",
                    (datetime.now().isoformat(),))

@app.route("/")
def home():
    cleanup_expired_otps()
    return render_template("index.html")

@app.route("/api/emails")
def emails():
    cleanup_expired_otps()
    category = request.args.get("category", "ALL").upper()
    query = request.args.get("q", "").strip().lower()
    with db() as con:
        rows = con.execute("SELECT * FROM emails ORDER BY received_at DESC").fetchall()
    data = []
    for row in rows:
        item = dict(row)
        if category == "OTP" and not item["is_otp"]:
            continue
        if category not in ("ALL", "OTP") and item["category"] != category:
            continue
        if query and query not in (item["sender"] + " " + item["subject"] + " " + item["body"]).lower():
            continue
        data.append(item)
    return jsonify(data)

@app.route("/api/summary/<int:email_id>")
def email_summary(email_id):
    with db() as con:
        row = con.execute("SELECT subject,body FROM emails WHERE id=?", (email_id,)).fetchone()
    if not row:
        return jsonify({"error":"Email not found"}), 404
    return jsonify({"summary": summarize(row["subject"], row["body"])})

@app.route("/api/email", methods=["POST"])
def add_email():
    payload = request.get_json(force=True)
    sender = (payload.get("sender") or "Unknown sender").strip()
    subject = (payload.get("subject") or "No subject").strip()
    body = (payload.get("body") or "").strip()
    if not body:
        return jsonify({"error":"Please enter an email message."}), 400
    category, is_otp = classify(subject, body, sender)
    otp = extract_otp(body) if is_otp else ""
    received = datetime.now()
    delete_after = (received + timedelta(hours=24)).isoformat() if is_otp else None
    with db() as con:
        cur = con.execute("""INSERT INTO emails
            (sender,subject,body,category,is_otp,otp_code,summary,received_at,delete_after)
            VALUES (?,?,?,?,?,?,?,?,?)""",
            (sender,subject,body,category,int(is_otp),otp,summarize(subject,body),received.isoformat(),delete_after))
        new_id = cur.lastrowid
    return jsonify({"ok":True,"id":new_id,"category":category,"is_otp":bool(is_otp)})

@app.route("/api/email/<int:email_id>", methods=["DELETE"])
def delete_email(email_id):
    with db() as con:
        con.execute("DELETE FROM emails WHERE id=?", (email_id,))
    return jsonify({"ok":True})

@app.route("/api/stats")
def stats():
    cleanup_expired_otps()
    with db() as con:
        rows = con.execute("SELECT category, COUNT(*) n FROM emails GROUP BY category").fetchall()
        total = con.execute("SELECT COUNT(*) FROM emails").fetchone()[0]
        otp = con.execute("SELECT COUNT(*) FROM emails WHERE is_otp=1").fetchone()[0]
    result = {r["category"]:r["n"] for r in rows}
    return jsonify({"total":total,"otp":otp,"categories":result})

if __name__ == "__main__":
    init_db()
    app.run(debug=True)
