import os
from datetime import datetime
from flask import Flask, request, jsonify, send_from_directory
from flask_sqlalchemy import SQLAlchemy
from flask_jwt_extended import JWTManager, create_access_token, jwt_required, get_jwt_identity, get_jwt
from flask_cors import CORS
from werkzeug.utils import secure_filename
import google.generativeai as genai
app = Flask(__name__)
CORS(app)

# Configuration
app.config['SQLALCHEMY_DATABASE_URI'] = 'sqlite:///hr_system.db'
app.config['SQLALCHEMY_TRACK_MODIFICATIONS'] = False
app.config['JWT_SECRET_KEY'] = 'super-secret-key-please-change-in-prod' # Normally from env variable
app.config['UPLOAD_FOLDER'] = os.path.join(app.root_path, 'uploads')
app.config['MAX_CONTENT_LENGTH'] = 16 * 1024 * 1024  # 16 MB limit

# Ensure upload directory exists
os.makedirs(app.config['UPLOAD_FOLDER'], exist_ok=True)

db = SQLAlchemy(app)
jwt = JWTManager(app)

gemini_api_key = os.environ.get("GEMINI_API_KEY", "")
if gemini_api_key:
    genai.configure(api_key=gemini_api_key)
    

# Models
class User(db.Model):
    __tablename__ = 'users'
    id = db.Column(db.Integer, primary_key=True)
    email = db.Column(db.String(120), unique=True, nullable=False)
    password = db.Column(db.String(255), nullable=False)
    role = db.Column(db.String(50), nullable=False)  # 'hr' or 'employee'
    is_verified = db.Column(db.Boolean, default=False)
    documents = db.relationship('EmployeeDocument', backref='user', lazy=True)

class EmployeeDocument(db.Model):
    __tablename__ = 'employee_documents'
    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.Integer, db.ForeignKey('users.id'), nullable=False)
    file_url = db.Column(db.String(255), nullable=False)
    status = db.Column(db.String(50), default='pending')  # pending / approved / rejected
    uploaded_at = db.Column(db.DateTime, default=datetime.utcnow)

class LeaveBalance(db.Model):
    __tablename__ = 'leave_balances'
    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.Integer, db.ForeignKey('users.id'), nullable=False)
    balance = db.Column(db.Integer, default=20)

class LeaveRequest(db.Model):
    __tablename__ = 'leave_requests'
    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.Integer, db.ForeignKey('users.id'), nullable=False)
    requested_at = db.Column(db.DateTime, default=datetime.utcnow)
    status = db.Column(db.String(50), default='pending')

# Create tables within app context
with app.app_context():
    db.create_all()

# --- Auth Routes ---
@app.route('/auth/signup', methods=['POST'])
def signup():
    data = request.json
    email = data.get('email')
    password = data.get('password')
    role = data.get('role')

    if not email or not password or not role:
        return jsonify({"message": "Missing fields"}), 400

    if User.query.filter_by(email=email).first():
        return jsonify({"message": "User already exists"}), 400

    new_user = User(email=email, password=password, role=role)
    if role == 'hr':
        new_user.is_verified = True # HR accounts are verified by default for access
    
    db.session.add(new_user)
    db.session.commit()

    token = create_access_token(
        identity=str(new_user.id), 
        additional_claims={"role": new_user.role, "is_verified": new_user.is_verified, "email": new_user.email}
    )
    return jsonify({
        "message": "User created successfully",
        "token": token,
        "user": {
            "id": new_user.id,
            "email": new_user.email,
            "role": new_user.role,
            "is_verified": new_user.is_verified
        }
    }), 201

@app.route('/auth/login', methods=['POST'])
def login():
    data = request.json
    email = data.get('email')
    password = data.get('password')

    user = User.query.filter_by(email=email, password=password).first()
    if not user:
        return jsonify({"message": "Invalid credentials"}), 401

    token = create_access_token(
        identity=str(user.id), 
        additional_claims={"role": user.role, "is_verified": user.is_verified, "email": user.email}
    )
    return jsonify({
        "token": token,
        "user": {
            "id": user.id,
            "email": user.email,
            "role": user.role,
            "is_verified": user.is_verified
        }
    }), 200

# --- Document Routes ---
def allowed_file(filename):
    return '.' in filename and filename.rsplit('.', 1)[1].lower() in {'pdf', 'doc', 'docx'}

@app.route('/upload-document', methods=['POST'])
@jwt_required()
def upload_document():
    current_user_id = int(get_jwt_identity())
    
    if 'file' not in request.files:
        return jsonify({"message": "No file part"}), 400
    
    file = request.files['file']
    if file.filename == '':
        return jsonify({"message": "No selected file"}), 400
        
    if file and allowed_file(file.filename):
        filename = secure_filename(file.filename)
        # Append timestamp to securely store unique files
        unique_filename = f"{current_user_id}_{int(datetime.utcnow().timestamp())}_{filename}"
        file_path = os.path.join(app.config['UPLOAD_FOLDER'], unique_filename)
        file.save(file_path)
        
        # Check if they already have one pending document, if so, reject upload
        existing_doc = EmployeeDocument.query.filter_by(user_id=current_user_id, status='pending').first()
        if existing_doc:
            return jsonify({"message": "You already have a pending document."}), 400

        doc = EmployeeDocument(user_id=current_user_id, file_url=unique_filename, status='pending')
        db.session.add(doc)
        db.session.commit()
        
        return jsonify({"message": "Uploaded successfully, waiting for approval"}), 200

    return jsonify({"message": "File type not allowed"}), 400

@app.route('/documents', methods=['GET'])
@jwt_required()
def get_documents():
    claims = get_jwt()
    if claims.get('role') != 'hr':
        return jsonify({"message": "Unauthorized"}), 403

    pending_docs = EmployeeDocument.query.filter_by(status='pending').all()
    results = []
    for doc in pending_docs:
        results.append({
            "id": doc.id,
            "user_id": doc.user_id,
            "email": doc.user.email,
            "file_url": doc.file_url,
            "status": doc.status,
            "uploaded_at": doc.uploaded_at.isoformat()
        })
    return jsonify(results), 200

@app.route('/approve/<int:doc_id>', methods=['POST'])
@jwt_required()
def approve_document(doc_id):
    claims = get_jwt()
    if claims.get('role') != 'hr':
        return jsonify({"message": "Unauthorized"}), 403

    doc = EmployeeDocument.query.get(doc_id)
    if not doc:
        return jsonify({"message": "Document not found"}), 404

    doc.status = 'approved'
    user = User.query.get(doc.user_id)
    if user:
        user.is_verified = True
        
    db.session.commit()
    return jsonify({"message": "Document approved successfully"}), 200

@app.route('/reject/<int:doc_id>', methods=['POST'])
@jwt_required()
def reject_document(doc_id):
    claims = get_jwt()
    if claims.get('role') != 'hr':
        return jsonify({"message": "Unauthorized"}), 403

    doc = EmployeeDocument.query.get(doc_id)
    if not doc:
        return jsonify({"message": "Document not found"}), 404

    doc.status = 'rejected'
    db.session.commit()
    return jsonify({"message": "Document rejected successfully"}), 200

@app.route('/my-document-status', methods=['GET'])
@jwt_required()
def my_document_status():
    current_user_id = int(get_jwt_identity())
    user = User.query.get(current_user_id)
    doc = EmployeeDocument.query.filter_by(user_id=current_user_id).order_by(EmployeeDocument.uploaded_at.desc()).first()
    
    if not doc:
        return jsonify({
            "status": "not_uploaded", 
            "message": "No document uploaded yet",
            "is_verified": user.is_verified
        }), 200
        
    return jsonify({
        "status": doc.status,
        "file_url": doc.file_url,
        "uploaded_at": doc.uploaded_at.isoformat(),
        "is_verified": user.is_verified
    }), 200

@app.route('/uploads/<path:filename>')
def download_file(filename):
    return send_from_directory(app.config['UPLOAD_FOLDER'], filename)

@app.route('/chat', methods=['POST'])
@jwt_required()
def chat():
    data = request.json
    message = data.get('message', '').lower()
    current_user_id = int(get_jwt_identity())

    if 'leave balance' in message:
        balance_record = LeaveBalance.query.filter_by(user_id=current_user_id).first()
        if not balance_record:
            balance_record = LeaveBalance(user_id=current_user_id, balance=20)
            db.session.add(balance_record)
            db.session.commit()
        return jsonify({"response": f"Your current leave balance is {balance_record.balance} days."})

    if 'apply leave' in message:
        balance_record = LeaveBalance.query.filter_by(user_id=current_user_id).first()
        if not balance_record:
            balance_record = LeaveBalance(user_id=current_user_id, balance=20)
            db.session.add(balance_record)
        
        if balance_record.balance > 0:
            leave_req = LeaveRequest(user_id=current_user_id)
            balance_record.balance -= 1
            db.session.add(leave_req)
            db.session.commit()
            return jsonify({"response": "I have successfully submitted your leave request. 1 day has been deducted from your balance."})
        else:
            return jsonify({"response": "You do not have enough leave balance to apply for leave."})
            
    if 'policy' in message:
        return jsonify({"response": "Our company policy allows 20 days of paid leave per year. You can request leaves through the dashboard or by asking me."})

    # Fallback to Gemini
    try:
        model = genai.GenerativeModel('gemini-1.5-flash')
        prompt = f"You are an HR assistant. Answer clearly and professionally. Keep responses short. User message: {message}"
        response = model.generate_content(prompt)
        text = response.text
    except Exception as e:
        print(f"Gemini API Error: {e}")
        text = "I'm sorry, I'm having trouble connecting to my AI brain at the moment. Make sure GEMINI_API_KEY is configured in the backend."
    
    return jsonify({"response": text})

if __name__ == '__main__':
    app.run(debug=True, port=5000)
