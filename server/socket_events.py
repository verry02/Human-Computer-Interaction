"""
Socket Events for Chess App.
Complete tournament match system with real-time gameplay.
"""

import time
from flask import request
from flask_socketio import emit, disconnect, join_room, leave_room
from database import SessionLocal, TournamentBooked, TournamentPast, Tournament, Profile, EloHistory
from crud import profile as crud_profile
from crud import tournament as crud_tournament
from datetime import datetime

# Global state for session management
active_users = {}   # user_id -> set(active_socket_ids)
sid_to_user = {}    # socket_id -> user_id

# ==========================================
# TOURNAMENT MATCH STATE
# ==========================================
# Match state storage (in-memory for demo)
# match_key = f"{id_tournament}_{match_id}"
active_matches = {}
# Structure: {
#   "tournament_1_match_1": {
#       "players": {player1_id: sid, player2_id: sid},
#       "player_info": {player1_id: {...}, player2_id: {...}},
#       "fen": "starting_fen",
#       "white_time": 600,  # seconds
#       "black_time": 600,
#       "white_id": player1_id,
#       "black_id": player2_id,
#       "turn": "w",
#       "last_move_time": timestamp,
#       "status": "waiting" | "intro" | "playing" | "finished",
#       "winner_id": None,
#       "intro_start_time": None,
#       "game_started": False
#   }
# }

# Time control per tournament type (seconds)
TIME_CONTROLS = {
    "bullet": 60,      # 1 min
    "blitz": 600,      # 10 min
    "rapid": 1800,     # 30 min
    "standard": 3600   # 1 hour
}

def get_match_key(id_tournament, match_id=None):
    """Generate unique key for a match. For demo, we use just tournament ID."""
    if match_id:
        return f"tournament_{id_tournament}_match_{match_id}"
    return f"tournament_{id_tournament}_final"


def get_time_for_type(tournament_type):
    """Get time control in seconds for tournament type."""
    return TIME_CONTROLS.get(tournament_type, 600)


def register_sockets(socketio):
    
    @socketio.on('connect')
    def handle_connect():
        print(f"Client connected: {request.sid}")

    @socketio.on('disconnect')
    def handle_disconnect():
        sid = request.sid
        
        # Check if this sid was in any match
        for match_key, match_data in list(active_matches.items()):
            for player_id, player_sid in list(match_data.get("players", {}).items()):
                if player_sid == sid:
                    print(f"Player {player_id} disconnected from match {match_key}")
                    # Mark player as disconnected but don't remove match yet
                    match_data["players"][player_id] = None
                    # Notify opponent
                    emit('opponent_disconnected', {}, room=match_key)
        
        if sid in sid_to_user:
            user_id = sid_to_user[sid]
            print(f"User {user_id} disconnected (SID: {sid})")
            
            if user_id in active_users:
                active_users[user_id].discard(sid)
                if not active_users[user_id]:
                    del active_users[user_id]
            
            del sid_to_user[sid]
        else:
            print(f"Client disconnected (SID: {sid})")

    @socketio.on('register_session')
    def handle_register_session(data):
        """Register a user session, enforcing single-session per user."""
        user_id = data.get('id_profile')
        sid = request.sid
        
        print(f"Attempting to register session for User {user_id} on SID {sid}")
        
        # Terminate any existing sessions for this user
        if user_id in active_users and active_users[user_id]:
            print(f"User {user_id} already active. Terminating old sessions...")
            for old_sid in list(active_users[user_id]):
                if old_sid != sid:
                    emit('force_logout', {'message': 'New login from another device/tab'}, room=old_sid)
                    disconnect(old_sid)

        if user_id not in active_users:
            active_users[user_id] = set()
        
        active_users[user_id].add(sid)
        sid_to_user[sid] = user_id
        
        print(f"Session registered for User {user_id} on SID {sid}")
        emit('session_registered', {'status': 'ok'}, room=sid)

    @socketio.on('logout')
    def handle_logout():
        """Handle user logout - cleanup session and disconnect."""
        sid = request.sid
        
        if sid in sid_to_user:
            user_id = sid_to_user[sid]
            print(f"User {user_id} logging out (SID: {sid})")
            
            # Remove from active users
            if user_id in active_users:
                active_users[user_id].discard(sid)
                if not active_users[user_id]:
                    del active_users[user_id]
            
            # Remove sid mapping
            del sid_to_user[sid]
            
            emit('logout_success', {'status': 'ok'}, room=sid)
            print(f"User {user_id} logged out successfully")
        else:
            print(f"Logout requested for unregistered SID: {sid}")
            emit('logout_success', {'status': 'ok'}, room=sid)

    @socketio.on('force_terminate_sessions')
    def handle_force_terminate(data):
        """Force terminate all sessions for a user (used for login from another device)."""
        username = data.get('username')
        password = data.get('password')
        
        print(f"Request to force terminate sessions for {username}")

        db = SessionLocal()
        try:
            profile = crud_profile.get_profile_by_username(db, username)
            
            if not profile or profile.password != password:
                print("Invalid credentials for force termination")
                emit('force_terminate_error', {'error': 'Invalid credentials'}, room=request.sid)
                return
            
            user_id = profile.id_profile
            
            if user_id in active_users:
                for target_sid in list(active_users[user_id]):
                    print(f"Force logging out SID {target_sid}")
                    emit('force_logout', {'message': 'Session terminated from another location'}, room=target_sid)
                    disconnect(target_sid)
                
                if user_id in active_users:
                    del active_users[user_id]
            
            print("All sessions terminated successfully")
            emit('sessions_terminated', {'status': 'ok'}, room=request.sid)

        finally:
            db.close()

    # ==========================================
    # TOURNAMENT MATCH EVENTS
    # ==========================================

    @socketio.on('join_tournament_match')
    def handle_join_tournament_match(data):
        """
        Player joins the tournament match room.
        For the demo, we use a simplified system where both players join the same "final" match.
        """
        id_tournament = data.get('id_tournament')
        id_profile = data.get('id_profile')
        sid = request.sid
        
        print(f"[MATCH] Player {id_profile} joining tournament {id_tournament} match")
        
        match_key = get_match_key(id_tournament)
        
        # Join socket room
        join_room(match_key)
        
        db = SessionLocal()
        try:
            # Get tournament info for time control
            tournament = crud_tournament.get_tournament_by_id(db, id_tournament)
            if not tournament:
                emit('match_error', {'error': 'Tournament not found'}, room=sid)
                return
            
            time_control = get_time_for_type(tournament.type)
            
            # Get player info
            profile = db.query(Profile).filter(Profile.id_profile == id_profile).first()
            player_info = {
                "id_profile": id_profile,
                "username": profile.username if profile else f"Player {id_profile}",
                "elo": crud_profile.get_profile_current_elo(db, profile.id_profile) if profile else 0,
                "nationality": profile.nationality if profile else None,
                "avatar": None
            }
            
            # Initialize match if not exists
            if match_key not in active_matches:
                # Get both booked players
                booked = db.query(TournamentBooked).filter(
                    TournamentBooked.id_tournament == id_tournament
                ).all()
                
                booked_ids = [b.id_profile for b in booked]
                
                if len(booked_ids) < 2:
                    emit('match_error', {'error': 'Not enough players booked'}, room=sid)
                    return
                
                # Assign colors: first player = white, second = black
                white_id = booked_ids[0]
                black_id = booked_ids[1]
                
                # Get opponent info
                opponent_profile = db.query(Profile).filter(
                    Profile.id_profile.in_(booked_ids),
                    Profile.id_profile != id_profile
                ).first()
                
                opponent_info = {
                    "id_profile": opponent_profile.id_profile if opponent_profile else None,
                    "username": opponent_profile.username if opponent_profile else "Opponent",
                    "elo": crud_profile.get_profile_current_elo(db, opponent_profile.id_profile) if opponent_profile else 0,
                    "nationality": opponent_profile.nationality if opponent_profile else None,
                    "avatar": None
                } if opponent_profile else None
                
                active_matches[match_key] = {
                    "id_tournament": id_tournament,
                    "players": {},
                    "player_info": {},
                    "fen": "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1",
                    "white_time": time_control,
                    "black_time": time_control,
                    "white_id": white_id,
                    "black_id": black_id,
                    "turn": "w",
                    "last_move_time": None,
                    "status": "waiting",
                    "winner_id": None,
                    "intro_start_time": None,
                    "game_started": False,
                    "tournament_type": tournament.type,
                    "tournament_name": tournament.name
                }
                print(f"[MATCH] Created match {match_key}: White={white_id}, Black={black_id}")
            
            match = active_matches[match_key]
            
            # Add player to match
            match["players"][id_profile] = sid
            match["player_info"][id_profile] = player_info
            
            # Determine player's color
            is_white = id_profile == match["white_id"]
            color = "white" if is_white else "black"
            
            print(f"[MATCH] Player {id_profile} is {color}. Players connected: {list(match['players'].keys())}")
            
            # Check if both players are now connected
            connected_players = [pid for pid, psid in match["players"].items() if psid is not None]
            
            if len(connected_players) >= 2 and match["status"] == "waiting":
                # Both players connected! Start intro sequence
                match["status"] = "intro"
                match["intro_start_time"] = time.time()
                
                # Get both player infos
                white_info = match["player_info"].get(match["white_id"], {})
                black_info = match["player_info"].get(match["black_id"], {})
                
                print(f"[MATCH] Both players connected! Starting intro...")
                
                # Emit intro event to both players
                socketio.emit('match_intro', {
                    'white': white_info,
                    'black': black_info,
                    'tournament_name': match.get("tournament_name", "Tournament"),
                    'round_name': "FINALE"  # For demo it's always finale
                }, room=match_key)
                
                # Schedule game start after 5 seconds (handled client-side)
            else:
                # Still waiting for opponent
                emit('waiting_for_opponent', {
                    'your_color': color,
                    'your_info': player_info
                }, room=sid)
            
            # Send current match state to joining player
            emit('match_state', {
                'status': match["status"],
                'your_color': color,
                'fen': match["fen"],
                'white_time': match["white_time"],
                'black_time': match["black_time"],
                'turn': match["turn"],
                'white_info': match["player_info"].get(match["white_id"]),
                'black_info': match["player_info"].get(match["black_id"]),
                'players_connected': len(connected_players)
            }, room=sid)
            
        finally:
            db.close()

    @socketio.on('leave_tournament_match')
    def handle_leave_tournament_match(data):
        """Player leaves the match room."""
        id_tournament = data.get('id_tournament')
        id_profile = data.get('id_profile')
        
        match_key = get_match_key(id_tournament)
        leave_room(match_key)
        
        if match_key in active_matches:
            match = active_matches[match_key]
            if id_profile in match["players"]:
                match["players"][id_profile] = None
                print(f"[MATCH] Player {id_profile} left match {match_key}")

    @socketio.on('start_game')
    def handle_start_game(data):
        """Client signals that intro is done and game should start."""
        id_tournament = data.get('id_tournament')
        
        match_key = get_match_key(id_tournament)
        
        if match_key not in active_matches:
            return
        
        match = active_matches[match_key]
        
        if match["status"] == "intro" and not match["game_started"]:
            match["status"] = "playing"
            match["game_started"] = True
            match["last_move_time"] = time.time()
            
            print(f"[MATCH] Game started for {match_key}")
            
            # Emit game start to all players
            socketio.emit('game_started', {
                'fen': match["fen"],
                'white_time': match["white_time"],
                'black_time': match["black_time"],
                'turn': match["turn"]
            }, room=match_key)

    @socketio.on('make_tournament_move')
    def handle_make_move(data):
        """Handle a chess move in the tournament match."""
        id_tournament = data.get('id_tournament')
        id_profile = data.get('id_profile')
        move = data.get('move')  # {from, to, promotion}
        fen = data.get('fen')    # New FEN after move
        
        match_key = get_match_key(id_tournament)
        
        if match_key not in active_matches:
            print(f"[MATCH] Move rejected: match {match_key} not found")
            return
        
        match = active_matches[match_key]
        
        if match["status"] != "playing":
            print(f"[MATCH] Move rejected: match not in playing state")
            return
        
        # Validate it's this player's turn
        current_turn = match["turn"]
        is_white_turn = current_turn == "w"
        player_is_white = id_profile == match["white_id"]
        
        if is_white_turn != player_is_white:
            print(f"[MATCH] Move rejected: not player's turn")
            return
        
        # Update timer
        now = time.time()
        if match["last_move_time"]:
            elapsed = now - match["last_move_time"]
            if current_turn == "w":
                match["white_time"] = max(0, match["white_time"] - elapsed)
            else:
                match["black_time"] = max(0, match["black_time"] - elapsed)
        
        match["last_move_time"] = now
        
        # Update match state
        match["fen"] = fen
        match["turn"] = "b" if current_turn == "w" else "w"
        
        print(f"[MATCH] Move by {id_profile}: {move}. New turn: {match['turn']}")
        
        # Broadcast move to opponent
        socketio.emit('opponent_move', {
            'move': move,
            'fen': fen,
            'white_time': match["white_time"],
            'black_time': match["black_time"],
            'turn': match["turn"]
        }, room=match_key)

    @socketio.on('game_over')
    def handle_game_over(data):
        """Handle game over (checkmate, stalemate, or time)."""
        id_tournament = data.get('id_tournament')
        winner_id = data.get('winner_id')
        reason = data.get('reason', 'checkmate')  # 'checkmate', 'timeout', 'resign', 'stalemate'
        
        match_key = get_match_key(id_tournament)
        
        if match_key not in active_matches:
            return
        
        match = active_matches[match_key]
        
        if match["status"] == "finished":
            return  # Already handled
        
        match["status"] = "finished"
        match["winner_id"] = winner_id
        
        loser_id = match["black_id"] if winner_id == match["white_id"] else match["white_id"]
        
        print(f"[MATCH] Game over! Winner: {winner_id}, Reason: {reason}")
        
        db = SessionLocal()
        try:
            # Update database
            tournament = crud_tournament.get_tournament_by_id(db, id_tournament)
            
            if tournament:
                # Remove from tournament_booked
                db.query(TournamentBooked).filter(
                    TournamentBooked.id_tournament == id_tournament,
                    TournamentBooked.id_profile.in_([winner_id, loser_id])
                ).delete(synchronize_session=False)
                
                # Add to tournament_past
                # Winner: position 0 (1st place)
                # Loser: position 1 (2nd place / top 2)
                winner_result = TournamentPast(
                    id_tournament=id_tournament,
                    id_profile=winner_id,
                    position=0  # Winner
                )
                loser_result = TournamentPast(
                    id_tournament=id_tournament,
                    id_profile=loser_id,
                    position=1  # Top 2
                )
                
                db.add(winner_result)
                db.add(loser_result)
                
                # --- UPDATE ELO ---
                # Winner +80, Loser -30
                
                # Update winner
                winner_profile = db.query(Profile).filter(Profile.id_profile == winner_id).first()
                if winner_profile:
                    new_winner_elo = winner_profile.current_elo + 80
                    winner_profile.current_elo = new_winner_elo
                    
                    # Add history
                    db.add(EloHistory(
                        id_profile=winner_id,
                        elo=new_winner_elo,
                        timestamp=datetime.now()
                    ))
                    
                # Update loser
                loser_profile = db.query(Profile).filter(Profile.id_profile == loser_id).first()
                if loser_profile:
                    new_loser_elo = max(0, loser_profile.current_elo - 30) # Prevent negative ELO
                    loser_profile.current_elo = new_loser_elo
                    
                    # Add history
                    db.add(EloHistory(
                        id_profile=loser_id,
                        elo=new_loser_elo,
                        timestamp=datetime.now()
                    ))

                # Mark tournament as concluded
                tournament.status = "concluso"
                
                db.commit()
                print(f"[MATCH] Database updated: Tournament {id_tournament} concluded")
            
        except Exception as e:
            print(f"[MATCH] Error updating database: {e}")
            db.rollback()
        finally:
            db.close()
        
        # Get player info for result screen
        winner_info = match["player_info"].get(winner_id, {})
        loser_info = match["player_info"].get(loser_id, {})
        
        # Broadcast game over to all players
        socketio.emit('match_over', {
            'winner_id': winner_id,
            'loser_id': loser_id,
            'winner_info': winner_info,
            'loser_info': loser_info,
            'reason': reason,
            'final_white_time': match["white_time"],
            'final_black_time': match["black_time"]
        }, room=match_key)
        
        # Clean up match after a delay (keep for result viewing)
        # In production, you'd use a proper cleanup mechanism
        # For demo, we'll leave it

    @socketio.on('sync_timer')
    def handle_sync_timer(data):
        """Sync timer between clients."""
        id_tournament = data.get('id_tournament')
        
        match_key = get_match_key(id_tournament)
        
        if match_key not in active_matches:
            return
        
        match = active_matches[match_key]
        
        if match["status"] != "playing":
            return
        
        # Calculate current times
        now = time.time()
        if match["last_move_time"]:
            elapsed = now - match["last_move_time"]
            if match["turn"] == "w":
                current_white = max(0, match["white_time"] - elapsed)
                current_black = match["black_time"]
            else:
                current_white = match["white_time"]
                current_black = max(0, match["black_time"] - elapsed)
        else:
            current_white = match["white_time"]
            current_black = match["black_time"]
        
        emit('timer_sync', {
            'white_time': current_white,
            'black_time': current_black,
            'turn': match["turn"]
        }, room=request.sid)

    @socketio.on('time_expired')
    def handle_time_expired(data):
        """Handle when a player's time runs out."""
        id_tournament = data.get('id_tournament')
        expired_player_id = data.get('expired_player_id')
        
        match_key = get_match_key(id_tournament)
        
        if match_key not in active_matches:
            return
        
        match = active_matches[match_key]
        
        if match["status"] != "playing":
            return
        
        # Determine winner (opponent of expired player)
        if expired_player_id == match["white_id"]:
            winner_id = match["black_id"]
        else:
            winner_id = match["white_id"]
        
        print(f"[MATCH] Time expired for player {expired_player_id}. Winner: {winner_id}")
        
        # Trigger game over
        handle_game_over({
            'id_tournament': id_tournament,
            'winner_id': winner_id,
            'reason': 'timeout'
        })

    # ==========================================
    # DRAW & REMATCH EVENTS
    # ==========================================

    @socketio.on('request_draw')
    def handle_request_draw(data):
        """Handle a draw request from a player."""
        id_tournament = data.get('id_tournament')
        id_profile = data.get('id_profile')
        
        match_key = get_match_key(id_tournament)
        
        if match_key not in active_matches:
            return
            
        match = active_matches[match_key]
        
        # Can only request draw while playing
        if match["status"] != "playing":
            return
            
        print(f"[MATCH] Draw requested by {id_profile}")
        
        # Notify both players (frontend will handle showing it only to opponent)
        # Or better, send only to opponent?
        # Let's broadcast, frontend checks ID.
        socketio.emit('draw_offer', {
            'offerer_id': id_profile,
            'offerer_name': match["player_info"].get(id_profile, {}).get("username", "Opponent")
        }, room=match_key)

    @socketio.on('respond_draw')
    def handle_respond_draw(data):
        """Handle response to draw request."""
        id_tournament = data.get('id_tournament')
        id_profile = data.get('id_profile')
        accepted = data.get('accepted')
        
        match_key = get_match_key(id_tournament)
        
        if match_key not in active_matches:
            return
            
        match = active_matches[match_key]
        
        if accepted:
            print(f"[MATCH] Draw accepted by {id_profile}")
            match["status"] = "draw_screen"
            match["rematch_votes"] = set()
            
            # Emit draw end to all
            socketio.emit('match_ended_draw', {}, room=match_key)
        else:
            print(f"[MATCH] Draw rejected by {id_profile}")
            # Find the other player to notify
            other_player_id = match["white_id"] if id_profile == match["black_id"] else match["black_id"]
            other_player_sid = match["players"].get(other_player_id)
            
            if other_player_sid:
                emit('draw_declined', {}, room=other_player_sid)

    @socketio.on('request_rematch')
    def handle_request_rematch(data):
        """Handle rematch request after draw."""
        id_tournament = data.get('id_tournament')
        id_profile = data.get('id_profile')
        
        match_key = get_match_key(id_tournament)
        
        if match_key not in active_matches:
            return
            
        match = active_matches[match_key]
        
        if match["status"] != "draw_screen":
            return
            
        # Add vote
        if "rematch_votes" not in match:
            match["rematch_votes"] = set()
            
        match["rematch_votes"].add(id_profile)
        print(f"[MATCH] Rematch requested by {id_profile}. Votes: {len(match['rematch_votes'])}/2")
        
        # If both voted, restart
        if len(match["rematch_votes"]) >= 2:
            print(f"[MATCH] Both players want rematch. Resetting...")
            
            # Reset match state
            time_control = get_time_for_type(match["tournament_type"])
            
            match["status"] = "intro"
            match["fen"] = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1"
            match["white_time"] = time_control
            match["black_time"] = time_control
            match["turn"] = "w"
            match["last_move_time"] = None
            match["winner_id"] = None
            match["game_started"] = False
            match["rematch_votes"] = set()
            match["intro_start_time"] = time.time()
            
            # Broadcast intro again
            white_info = match["player_info"].get(match["white_id"], {})
            black_info = match["player_info"].get(match["black_id"], {})
            
            socketio.emit('match_intro', {
                'white': white_info,
                'black': black_info,
                'tournament_name': match.get("tournament_name", "Tournament"),
                'round_name': "FINALE"
            }, room=match_key)

    # ==========================================
    # LEGACY EVENTS (for compatibility)
    # ==========================================
    
    @socketio.on('join_tournament_channel')
    def handle_join_tournament_channel(data):
        """Join a tournament's update channel."""
        id_tournament = data.get('id_tournament')
        room = f"tournament_{id_tournament}"
        join_room(room)
        print(f"Client {request.sid} joined tournament channel {room}")

    @socketio.on('leave_tournament_channel')
    def handle_leave_tournament_channel(data):
        """Leave a tournament's update channel."""
        id_tournament = data.get('id_tournament')
        room = f"tournament_{id_tournament}"
        leave_room(room)
        print(f"Client {request.sid} left tournament channel {room}")

    @socketio.on('join_match')
    def handle_join_match(data):
        """Legacy: Join match room (redirects to new handler)."""
        match_id = data.get('match_id')
        id_tournament = data.get('id_tournament')
        room = f"match_{match_id}"
        join_room(room)

    @socketio.on('request_game_state')
    def handle_request_game_state(data):
        """Request current game state."""
        id_tournament = data.get('id_tournament')
        match_key = get_match_key(id_tournament)
        
        if match_key in active_matches:
            match = active_matches[match_key]
            emit('sync_game_state', {
                'fen': match["fen"],
                'white_time': match["white_time"],
                'black_time': match["black_time"],
                'turn': match["turn"],
                'status': match["status"]
            }, room=request.sid)
