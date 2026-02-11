"""
Tournament API endpoints.
New simplified system with programmed/fixed tournaments.
"""

from flask import Blueprint, jsonify, request
from database import SessionLocal, Tournament, TournamentBooked, TournamentPast, Profile
from crud import tournament as crud_tournament
from crud import profile as crud_profile
from datetime import datetime

tournament_bp = Blueprint('tournament_bp', __name__, url_prefix='/tournament')

def get_db_session():
    return SessionLocal()


# ==========================================
# TOURNAMENT LIST ENDPOINTS
# ==========================================

@tournament_bp.route('/', methods=['GET'])
def get_all():
    """Get all tournaments (admin/debug)."""
    db = get_db_session()
    try:
        tournaments = crud_tournament.get_all_tournaments(db)
        return jsonify([format_tournament(db, t) for t in tournaments])
    finally:
        db.close()


@tournament_bp.route('/upcoming', methods=['GET'])
def get_upcoming():
    """
    Get upcoming/bookable tournaments where user is NOT enrolled.
    Query param: id_profile (optional)
    """
    db = get_db_session()
    try:
        user_id = request.args.get('id_profile')
        tournaments = crud_tournament.get_upcoming_tournaments(db, id_profile=int(user_id) if user_id else None)
        return jsonify([format_tournament(db, t) for t in tournaments])
    finally:
        db.close()


@tournament_bp.route('/mine', methods=['GET'])
def get_my_tournaments():
    """
    Get tournaments user is enrolled in (prenotabile or attivo).
    Query param: id_profile (required)
    """
    db = get_db_session()
    try:
        user_id = request.args.get('id_profile')
        if not user_id:
            return jsonify({"error": "id_profile required"}), 400
        
        tournaments = crud_tournament.get_my_tournaments(db, int(user_id))
        return jsonify([format_tournament(db, t, is_enrolled=True) for t in tournaments])
    finally:
        db.close()


@tournament_bp.route('/past', methods=['GET'])
def get_past_tournaments():
    """
    Get past tournaments where user participated with their results.
    Query param: id_profile (required)
    """
    db = get_db_session()
    try:
        user_id = request.args.get('id_profile')
        if not user_id:
            return jsonify({"error": "id_profile required"}), 400
        
        tournaments = crud_tournament.get_past_tournaments(db, int(user_id))
        result = []
        for t in tournaments:
            data = format_tournament(db, t)
            # Add user's position/rank
            data['user_position'] = getattr(t, 'user_position', None)
            data['user_rank'] = crud_tournament.position_to_rank_string(t.user_position) if hasattr(t, 'user_position') else None
            result.append(data)
        return jsonify(result)
    finally:
        db.close()


# ==========================================
# TOURNAMENT DETAIL ENDPOINT
# ==========================================

@tournament_bp.route('/<int:id_tournament>', methods=['GET'])
def get_tournament(id_tournament):
    """Get single tournament details."""
    db = get_db_session()
    try:
        tournament = crud_tournament.get_tournament_by_id(db, id_tournament)
        if not tournament:
            return jsonify({"error": "Tournament not found"}), 404
        
        user_id = request.args.get('id_profile')
        is_enrolled = False
        if user_id:
            is_enrolled = crud_tournament.is_user_subscribed(db, id_tournament, int(user_id))
        
        data = format_tournament(db, tournament, is_enrolled=is_enrolled)
        
        # Add list of enrolled players (for display)
        booked = db.query(TournamentBooked).filter(
            TournamentBooked.id_tournament == id_tournament
        ).all()
        
        players = []
        for b in booked:
            profile = db.query(Profile).filter(Profile.id_profile == b.id_profile).first()
            if profile:
                players.append({
                    "id_profile": profile.id_profile,
                    "username": profile.username,
                    "elo": crud_profile.get_profile_current_elo(db, profile.id_profile),
                    "image_path": None
                })
        data['enrolled_players'] = players
        
        return jsonify(data)
    finally:
        db.close()


# ==========================================
# BOOKING ENDPOINTS (Subscribe/Unsubscribe)
# ==========================================

@tournament_bp.route('/<int:id_tournament>/join', methods=['POST'])
def join_tournament(id_tournament):
    """Subscribe user to a tournament."""
    db = get_db_session()
    try:
        data = request.json
        id_profile = data.get('id_profile')
        
        if not id_profile:
            return jsonify({"error": "id_profile required"}), 400
        
        booking, msg = crud_tournament.subscribe_to_tournament(db, id_tournament, int(id_profile))
        
        if not booking:
            return jsonify({"error": msg}), 400
        
        # Emit socket event for real-time update
        from socket_instance import socketio
        socketio.emit('tournament_update', {
            'id_tournament': id_tournament,
            'action': 'join',
            'id_profile': id_profile
        })
        
        return jsonify({"success": True, "message": msg})
    finally:
        db.close()


@tournament_bp.route('/<int:id_tournament>/leave', methods=['POST'])
def leave_tournament(id_tournament):
    """Unsubscribe user from a tournament."""
    db = get_db_session()
    try:
        data = request.json
        id_profile = data.get('id_profile')
        
        if not id_profile:
            return jsonify({"error": "id_profile required"}), 400
        
        success, msg = crud_tournament.unsubscribe_from_tournament(db, id_tournament, int(id_profile))
        
        if not success:
            return jsonify({"error": msg}), 400
        
        # Emit socket event for real-time update
        from socket_instance import socketio
        socketio.emit('tournament_update', {
            'id_tournament': id_tournament,
            'action': 'leave',
            'id_profile': id_profile
        })
        
        return jsonify({"success": True, "message": msg})
    finally:
        db.close()


# ==========================================
# ADMIN ENDPOINTS
# ==========================================

@tournament_bp.route('/', methods=['POST'])
def create_tournament():
    """Create a new tournament (admin)."""
    db = get_db_session()
    try:
        data = request.json
        
        name = data.get('name')
        start_date = data.get('start_date')  # ISO format string
        n_players = data.get('n_players', 8)
        elo_min = data.get('elo_min', 0)
        tournament_type = data.get('type', '5')
        status = data.get('status', 'prenotabile')
        image = data.get('image')
        
        if not name or not start_date:
            return jsonify({"error": "Missing required fields: name, start_date"}), 400
        
        start_dt = datetime.fromisoformat(start_date)
        
        tournament = crud_tournament.create_tournament(
            db, name, start_dt, n_players, elo_min, tournament_type, status, image
        )
        
        return jsonify({"success": True, "id": tournament.id_tournament})
    except Exception as e:
        return jsonify({"error": str(e)}), 400
    finally:
        db.close()


@tournament_bp.route('/<int:id_tournament>', methods=['DELETE'])
def delete_tournament(id_tournament):
    """Delete a tournament (admin)."""
    db = get_db_session()
    try:
        success, msg = crud_tournament.delete_tournament(db, id_tournament)
        if not success:
            return jsonify({"error": msg}), 404
        return jsonify({"success": True, "message": msg})
    finally:
        db.close()


@tournament_bp.route('/seed', methods=['POST'])
def seed_tournaments():
    """
    Seed database with sample tournaments for testing.
    Creates upcoming (2027), past (2025), NO active tournaments.
    """
    from datetime import timedelta
    
    db = get_db_session()
    try:
        # Clear existing tournament data
        db.query(TournamentPast).delete()
        db.query(TournamentBooked).delete()
        db.query(Tournament).delete()
        db.commit()
        
        # ==========================================
        # UPCOMING TOURNAMENTS (2027) - prenotabile
        # ==========================================
        
        upcoming_tournaments = [
            Tournament(
                name="Dragon Cup",
                image="dragon_cup.png",
                start_date=datetime(2027, 3, 15, 17, 0),  # March 15, 2027 at 5 PM
                n_players=128,
                elo_min=1500,
                type="15",
                status="prenotabile"
            ),
            Tournament(
                name="Knight Cup",
                image="knight_cup.png",
                start_date=datetime(2027, 3, 15, 21, 0),  # March 15, 2027 at 9 PM
                n_players=64,
                elo_min=1000,
                type="10",
                status="prenotabile"
            ),
            Tournament(
                name="Elf Cup",
                image="elf_cup.png",
                start_date=datetime(2027, 3, 20, 18, 30),  # March 20, 2027 at 6:30 PM
                n_players=128,
                elo_min=0,
                type="15",
                status="prenotabile"
            ),
            Tournament(
                name="Magic Cup",
                image="magic_cup.png",
                start_date=datetime(2027, 3, 21, 18, 30),  # March 21, 2027 at 6:30 PM
                n_players=64,
                elo_min=0,
                type="5",
                status="prenotabile"
            ),
            Tournament(
                name="Dragon Cup Spring",
                image="dragon_cup.png",
                start_date=datetime(2027, 4, 5, 16, 0),
                n_players=32,
                elo_min=2000,
                type="5",
                status="prenotabile"
            ),
            Tournament(
                name="Knight Cup Elite",
                image="knight_cup.png",
                start_date=datetime(2027, 4, 10, 20, 0),
                n_players=16,
                elo_min=1500,
                type="10",
                status="prenotabile"
            ),
        ]
        
        db.add_all(upcoming_tournaments)
        db.commit()
        
        # ==========================================
        # PAST TOURNAMENTS (2025) - concluso
        # ==========================================
        
        past_tournaments = [
            Tournament(
                name="Dragon Cup",
                image="dragon_cup.png",
                start_date=datetime(2025, 11, 12, 17, 0),
                n_players=128,
                elo_min=1500,
                type="15",
                status="concluso"
            ),
            Tournament(
                name="Magic Cup",
                image="magic_cup.png",
                start_date=datetime(2025, 10, 5, 14, 0),
                n_players=64,
                elo_min=0,
                type="5",
                status="concluso"
            ),
            Tournament(
                name="Elf Cup Winter",
                image="elf_cup.png",
                start_date=datetime(2025, 12, 20, 19, 0),
                n_players=64,
                elo_min=500,
                type="10",
                status="concluso"
            ),
            Tournament(
                name="Knight Cup Finals",
                image="knight_cup.png",
                start_date=datetime(2025, 9, 15, 15, 0),
                n_players=32,
                elo_min=1000,
                type="15",
                status="concluso"
            ),
        ]
        
        db.add_all(past_tournaments)
        db.commit()
        
        # ==========================================
        # ADD SAMPLE BOOKINGS AND PAST RESULTS
        # ==========================================
        
        # Get user from request or first profile
        data = request.json or {}
        user_id = data.get('id_profile')
        
        if not user_id:
            user = db.query(Profile).first()
            if user:
                user_id = user.id_profile
        
        if user_id:
            # Book user into some upcoming tournaments
            # Book into Elf Cup and Magic Cup
            elf_cup = db.query(Tournament).filter(
                Tournament.name == "Elf Cup",
                Tournament.status == "prenotabile"
            ).first()
            
            magic_cup = db.query(Tournament).filter(
                Tournament.name == "Magic Cup",
                Tournament.status == "prenotabile"
            ).first()
            
            if elf_cup:
                booking1 = TournamentBooked(id_tournament=elf_cup.id_tournament, id_profile=user_id)
                db.add(booking1)
                
            if magic_cup:
                booking2 = TournamentBooked(id_tournament=magic_cup.id_tournament, id_profile=user_id)
                db.add(booking2)
            
            # Add some fake players to upcoming tournaments
            other_profiles = db.query(Profile).filter(Profile.id_profile != user_id).all()
            
            # Add to Dragon Cup
            dragon_cup = db.query(Tournament).filter(
                Tournament.name == "Dragon Cup",
                Tournament.status == "prenotabile"
            ).first()
            if dragon_cup:
                for i, p in enumerate(other_profiles[:60]):  # 60 fake players
                    db.add(TournamentBooked(id_tournament=dragon_cup.id_tournament, id_profile=p.id_profile))
            
            # Add to Knight Cup
            knight_cup = db.query(Tournament).filter(
                Tournament.name == "Knight Cup",
                Tournament.status == "prenotabile"
            ).first()
            if knight_cup:
                for i, p in enumerate(other_profiles[:50]):  # 50 fake players
                    db.add(TournamentBooked(id_tournament=knight_cup.id_tournament, id_profile=p.id_profile))
            
            db.commit()
            
            # Add past results for user
            past_dragon = db.query(Tournament).filter(
                Tournament.name == "Dragon Cup",
                Tournament.status == "concluso"
            ).first()
            
            past_magic = db.query(Tournament).filter(
                Tournament.name == "Magic Cup",
                Tournament.status == "concluso"
            ).first()
            
            if past_dragon:
                # User got top 8 (position = 3, since 2^3 = 8)
                db.add(TournamentPast(id_tournament=past_dragon.id_tournament, id_profile=user_id, position=3))
            
            if past_magic:
                # User won! (position = 0, since 2^0 = 1)
                db.add(TournamentPast(id_tournament=past_magic.id_tournament, id_profile=user_id, position=0))
            
            db.commit()
        
        return jsonify({
            "success": True,
            "message": "Tournaments seeded successfully",
            "upcoming_count": len(upcoming_tournaments),
            "past_count": len(past_tournaments)
        })
        
    except Exception as e:
        db.rollback()
        return jsonify({"error": str(e)}), 500
    finally:
        db.close()


# ==========================================
# HELPER FUNCTIONS
# ==========================================

def format_tournament(db, tournament: Tournament, is_enrolled: bool = False) -> dict:
    """Format tournament for API response."""
    
    current_players = crud_tournament.get_tournament_current_players(db, tournament.id_tournament)
    level_name = crud_tournament.get_level_name_from_elo(tournament.elo_min)
    time_control = crud_tournament.get_time_control_display(tournament.type)
    
    return {
        "id_tournament": tournament.id_tournament,
        "name": tournament.name,
        "image_path": tournament.image,  # Keep same key for frontend compatibility
        "start_date": tournament.start_date.isoformat(),
        "n_players": tournament.n_players,
        "total_players": tournament.n_players,  # Alias for frontend
        "current_players": current_players,
        "elo_min": tournament.elo_min,
        "level_name": level_name,
        "type": tournament.type,
        "time_control": time_control,
        "status": tournament.status,
        "is_enrolled": is_enrolled
    }
