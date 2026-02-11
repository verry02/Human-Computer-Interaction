import React from 'react';
import './TournamentBracket.css';

const TournamentBracket = ({ bracket, userProfileId, onJoinMatch }) => {
    if (!bracket || bracket.length === 0) return <div className="empty-bracket">Bracket generating...</div>;

    return (
        <div className="bracket-container">
            {bracket.map((round, rIndex) => (
                <div key={rIndex} className="bracket-round">
                    <h4 className="round-title">Round {round.round}</h4>
                    <div className="round-matches">
                        {round.matches.map((match, mIndex) => {
                            const isMyMatch = match.p1 === userProfileId || match.p2 === userProfileId;
                            const p1Name = match.p1_name || (match.p1 ? `Player ${match.p1}` : "TBD");
                            const p2Name = match.p2_name || (match.p2 ? `Player ${match.p2}` : "TBD");

                            return (
                                <div key={mIndex} className={`bracket-match ${isMyMatch ? 'highlight' : ''}`}>
                                    <div className={`match-player ${match.winner === match.p1 ? 'winner' : ''}`}>
                                        <span className="name">{p1Name}</span>
                                    </div>
                                    <div className={`match-player ${match.winner === match.p2 ? 'winner' : ''}`}>
                                        <span className="name">{p2Name}</span>
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                </div>
            ))}
        </div>
    );
};

export default TournamentBracket;
