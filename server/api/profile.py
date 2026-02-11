from flask import Blueprint, jsonify, request, current_app
from database import SessionLocal, TournamentPast
from crud import profile as crud_profile
from datetime import datetime

profile_bp = Blueprint('profile_bp', __name__, url_prefix='/profile')

def get_db_session():
    return SessionLocal()


def profile_to_dict(db, profile):
    """Convert a profile object to a dictionary."""
    current_elo = crud_profile.get_profile_current_elo(db, profile.id_profile)
    
    # Calculate tournament stats
    tournaments_played = db.query(TournamentPast).filter(
        TournamentPast.id_profile == profile.id_profile
    ).count()
    
    tournaments_won = db.query(TournamentPast).filter(
        TournamentPast.id_profile == profile.id_profile,
        TournamentPast.position == 0
    ).count()

    return {
        "id_profile": profile.id_profile,
        "username": profile.username,
        "checkpoint": profile.checkpoint,
        "nationality": profile.nationality,
        "current_elo": current_elo,
        "tournaments_played": tournaments_played,
        "tournaments_won": tournaments_won
    }


@profile_bp.route('/', methods=['POST'])
def create_profile():
    db = get_db_session()
    try:
        data = request.json
        if not data or 'username' not in data or 'password' not in data:
            return jsonify({"error": "Username and password are required"}), 400
        
        existing = crud_profile.get_profile_by_username(db, data['username'])
        if existing:
            return jsonify({"error": "Username already exists"}), 400

        elo_timestamp = None
        if 'elo_timestamp' in data:
            try:
                elo_timestamp = datetime.fromisoformat(data['elo_timestamp'])
            except ValueError:
                pass

        profile = crud_profile.create_profile(
            db, 
            username=data['username'], 
            password=data['password'], 
            checkpoint=data.get('checkpoint', 0),
            nationality=data.get('nationality'),
            elo=data.get('elo', data.get('current_elo', 200)), # Accept elo or current_elo
            elo_timestamp=elo_timestamp
        )
        
        return jsonify(profile_to_dict(db, profile)), 201
    finally:
        db.close()


@profile_bp.route('/all', methods=['GET'])
def read_profiles():
    db = get_db_session()
    try:
        profiles = crud_profile.get_profiles(db)
        result = [profile_to_dict(db, p) for p in profiles]
        return jsonify(result)
    finally:
        db.close()


@profile_bp.route('/<int:profile_id>', methods=['GET'])
def read_profile(profile_id):
    db = get_db_session()
    try:
        profile = crud_profile.get_profile(db, profile_id)
        if not profile:
            return jsonify({"error": "Profile not found"}), 404
        
        # Calculate tournament stats dynamically - REMOVED per request
        
        # Calculate tournament stats dynamically - REMOVED per request
        
        return jsonify(profile_to_dict(db, profile))
    finally:
        db.close()


@profile_bp.route('/login', methods=['POST'])
def login():
    db = get_db_session()
    try:
        data = request.json
        if not data or 'username' not in data or 'password' not in data:
            return jsonify({"error": "Missing credentials"}), 400
            
        profile = crud_profile.get_profile_by_username(db, data['username'])
        if not profile or profile.password != data['password']:
            return jsonify({"error": "Invalid credentials"}), 401
        
        # Calculate tournament stats dynamically - REMOVED
        
        # Calculate tournament stats dynamically - REMOVED
        
        return jsonify(profile_to_dict(db, profile))
    finally:
        db.close()


@profile_bp.route('/<int:profile_id>', methods=['DELETE'])
def delete_profile(profile_id):
    db = get_db_session()
    try:
        profile = crud_profile.remove_profile(db, profile_id)
        if not profile:
            return jsonify({"error": "Profile not found"}), 404
        return jsonify({"message": "Profile deleted"})
    finally:
        db.close()


@profile_bp.route('/<int:profile_id>/checkpoint', methods=['PUT'])
def update_checkpoint(profile_id):
    db = get_db_session()
    try:
        data = request.json
        if not data or 'checkpoint' not in data:
            return jsonify({"error": "Checkpoint value required"}), 400
            
        profile = crud_profile.update_profile_checkpoint(db, profile_id, data['checkpoint'])
        if not profile:
            return jsonify({"error": "Profile not found"}), 404
            
        return jsonify({
            "id_profile": profile.id_profile, 
            "username": profile.username, 
            "checkpoint": profile.checkpoint
        })
    finally:
        db.close()


@profile_bp.route('/<int:profile_id>/info', methods=['PUT'])
def update_info(profile_id):
    db = get_db_session()
    try:
        data = request.json
        if not data:
            return jsonify({"error": "Data required"}), 400
            
        elo_timestamp = None
        if 'elo_timestamp' in data:
            try:
                elo_timestamp = datetime.fromisoformat(data['elo_timestamp'])
            except ValueError:
                pass

        profile = crud_profile.update_profile_info(
            db, 
            profile_id, 
            nationality=data.get('nationality'),
            elo=data.get('elo', data.get('current_elo')),
            elo_timestamp=elo_timestamp
        )
        
        if not profile:
            return jsonify({"error": "Profile not found"}), 404
        
        return jsonify(profile_to_dict(db, profile))
    finally:
        db.close()


@profile_bp.route('/<int:profile_id>/elo-history', methods=['GET'])
def get_history(profile_id):
    db = get_db_session()
    try:
        if current_app:
            pass  # just to ensure context if needed
        history = crud_profile.get_elo_history(db, profile_id)
        return jsonify([
            {
                "elo": h.elo,
                "timestamp": h.timestamp.isoformat()
            } for h in history
        ])
    finally:
        db.close()

@profile_bp.route('/<int:profile_id>/elo-history', methods=['POST'])
def add_elo_history(profile_id):
    """Add a specific ELO history entry."""
    db = get_db_session()
    try:
        data = request.json
        if not data or 'elo' not in data:
             return jsonify({"error": "ELO value required"}), 400
             
        elo = data['elo']
        timestamp = None
        if 'timestamp' in data and data['timestamp']:
            try:
                timestamp = datetime.fromisoformat(data['timestamp'])
            except ValueError:
                return jsonify({"error": "Invalid timestamp format (ISO 8601 required)"}), 400
        
        entry = crud_profile.add_elo_entry(db, profile_id, elo, timestamp)
        
        return jsonify({
            "id_history": entry.id_history,
            "id_profile": entry.id_profile,
            "elo": entry.elo,
            "timestamp": entry.timestamp.isoformat()
        }), 201
    finally:
        db.close()

@profile_bp.route('/<int:profile_id>/tournament-result', methods=['POST'])
def add_tournament_result(profile_id):
    """Assign a past tournament result to a profile."""
    from crud import tournament as crud_tournament
    db = get_db_session()
    try:
        data = request.json
        if not data or 'id_tournament' not in data or 'position' not in data:
             return jsonify({"error": "Tournament ID and Position required"}), 400
             
        # Check if tournament exists
        tournament = crud_tournament.get_tournament_by_id(db, data['id_tournament'])
        if not tournament:
            return jsonify({"error": "Tournament not found"}), 404
            
        result = crud_tournament.add_past_result(
            db, 
            id_tournament=data['id_tournament'],
            id_profile=profile_id,
            position=data['position']
        )
        
        return jsonify({
            "message": "Result added",
            "id": result.id
        }), 201
    finally:
        db.close()
