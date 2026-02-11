import React, { useEffect } from 'react';
import { X, Question, Crown, GameController } from 'phosphor-react';
import './InfoModal.css';

export default function InfoModal({ isOpen, onClose, title = "Stories Guide", children }) {
    useEffect(() => {
        if (isOpen) {
            document.body.style.overflow = 'hidden';
        } else {
            document.body.style.overflow = 'unset';
        }

        return () => {
            document.body.style.overflow = 'unset';
        };
    }, [isOpen]);

    if (!isOpen) return null;

    return (
        <div className="modal-overlay" onClick={onClose}>
            <div className="info-modal-content" onClick={e => e.stopPropagation()}>
                <div className="modal-header">
                    <h2 className="modal-title">{title}</h2>
                    <button className="close-btn" onClick={onClose}>
                        <X size={20} weight="bold" />
                    </button>
                </div>

                <div className="modal-body">
                    {children ? (
                        <div className="guide-section">{children}</div>
                    ) : (
                        <div className="guide-section">
                            <h3><Question size={24} color="#4F46E5" weight="duotone" /> How to play</h3>

                            <div className="step-list">
                                <div className="step-item">
                                    <div className="step-number">1</div>
                                    <div className="step-content">
                                        <h4>The Map Path</h4>
                                        <p style={{ fontSize: '0.9rem', color: '#64748B', marginBottom: '0.5rem' }}>Follow the path to learn chess secrets!</p>
                                        <ul>
                                            <li><strong>Active:</strong> The square with your character ♟️ is your current story.</li>
                                            <li><strong>Completed:</strong> Dark squares are stories you have already finished.</li>
                                            <li><strong>Locked:</strong> Finish the current story to unlock the next one <span role="img" aria-label="lock">🔒</span>.</li>
                                        </ul>
                                    </div>
                                </div>

                                <div className="step-item">
                                    <div className="step-number">2</div>
                                    <div className="step-content">
                                        <h4><Crown size={18} weight="fill" style={{ verticalAlign: 'middle', marginRight: '4px', color: '#dc2626' }} /> BOSS FIGHT!</h4>
                                        <p style={{ fontSize: '0.9rem', color: '#64748B', marginBottom: '0.5rem' }}>Watch out! Every five levels you will find a Boss Tower.</p>
                                        <ul>
                                            <li>This is a special challenge.</li>
                                            <li>You must defeat the Boss to continue your journey!</li>
                                        </ul>
                                    </div>
                                </div>

                                <div className="step-item">
                                    <div className="step-number">3</div>
                                    <div className="step-content">
                                        <h4><GameController size={18} weight="fill" style={{ verticalAlign: 'middle', marginRight: '4px', color: '#4F46E5' }} /> Controls</h4>
                                        <ul>
                                            <li><strong>Start Next:</strong> Tap the big button to play the current story immediately.</li>
                                            <li><strong>Index (top-right):</strong> View the full list of stories as a table.</li>
                                            <li><strong>Tournaments (bottom):</strong> Switch to online tournaments against other players.</li>
                                        </ul>
                                    </div>
                                </div>
                            </div>
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
}
