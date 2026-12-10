# MAILBOT — Local Smart Email Manager

A starter project using Python Flask, HTML, CSS, JavaScript and SQLite.

## 1. Requirements
- Python 3.10 or newer
- VS Code
- A browser (Chrome recommended)

## 2. Open in VS Code
1. Extract `MAILBOT.zip`.
2. In VS Code choose **File → Open Folder** and select the `MAILBOT` folder.
3. Open Terminal → New Terminal.

## 3. Install and run

Windows:
```powershell
py -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
python app.py
```

If `py` does not work, try `python` instead.

Mac/Linux:
```bash
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
python app.py
```

Open the local address printed in the terminal (usually http://127.0.0.1:5000).

## 4. Try the features
- Demo emails are created automatically on first run.
- Use **Add email** to paste a message and let MAILBOT classify it.
- Include words like `urgent`, `deadline`, `meeting`, `newsletter`, or `OTP` to test classification.
- OTP emails appear under **Others** and **OTP Manager**.
- OTP demo messages are automatically removed after 24 hours. This is a local demo policy, not a Gmail deletion.
- Select a message to see its offline extractive summary and use Read summary.

## 5. Important limitations / next development steps
- This starter uses sample/local emails. It does **not** connect to Gmail or read your real inbox.
- The summary is an offline extractive summary, not a cloud generative-AI summary.
- Browser speech recognition availability varies. Some browsers require internet for recognition; do not assume voice recognition works offline. Speech read-aloud may use installed browser/OS voices.
- Image OCR is not wired into this starter yet. For offline OCR, install Tesseract OCR on your computer and add `pytesseract` plus an image upload endpoint, or bundle a local OCR engine.
- The app stores only locally entered/demo emails in `mailbot.db`. Back up this file if you need to keep your local data.
- Never automatically delete real OTP messages from Gmail without a clear confirmation and a user-configured retention rule. This starter only deletes its own local demo records.
- Do not paste real passwords, OTPs, or private email content into a demo app.

## 6. Suggested next modules
1. Gmail OAuth integration with read-only access first.
2. User-approved Gmail label/archive/delete actions.
3. Offline OCR with a locally installed Tesseract engine.
4. Offline speech recognition with a local engine such as Vosk.
5. Better configurable classification rules and user corrections.
