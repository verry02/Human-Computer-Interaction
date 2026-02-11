from flask import Flask, send_from_directory
from flask_cors import CORS
from flask_socketio import SocketIO
from socket_instance import socketio
from database import engine, Base
from api.lesson import lesson_bp
from api.profile import profile_bp
from api.tournament import tournament_bp
from api.level import level_bp
from socket_events import register_sockets

# Create database tables if they don't exist
# Although create_db.py exists, it's good practice to ensure they exist on startup or just rely on create_db.py
Base.metadata.create_all(bind=engine) 

app = Flask(__name__)

# Enable CORS
CORS(app)
socketio.init_app(app, cors_allowed_origins="*")


# Register Blueprints
app.register_blueprint(lesson_bp)
app.register_blueprint(profile_bp)
app.register_blueprint(tournament_bp)
app.register_blueprint(level_bp)


# Register Sockets
register_sockets(socketio)

@app.route('/')
def home():
    return "Chess App Server is running!"

@app.route('/admin')
def admin():
    return send_from_directory('.', 'admin.html')

@app.route('/assets/<path:path>')
def serve_assets(path):
    return send_from_directory('assets', path)

if __name__ == "__main__":
    socketio.run(app, host="0.0.0.0", port=5000, debug=True)
