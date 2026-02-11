import React, { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { Chessboard } from 'react-chessboard';
import axios from 'axios';
import { API_URL, updateCheckpoint } from '../services/api';
import { ChevronRight, X, CheckCircle, Home as HomeIcon, AlertCircle, ArrowLeft, Info, HelpCircle } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { Question, Ear, Eye, GameController, ArrowRight as ArrowRightPhos } from 'phosphor-react';
import './Exercise.css';
import '../components/InfoModal.css';

export default function Exercise() {
    const { lessonId } = useParams();
    const navigate = useNavigate();

    // Data State
    const [exercises, setExercises] = useState([]);
    const [currentIdx, setCurrentIdx] = useState(0);
    const [loading, setLoading] = useState(true);

    // Interaction State
    const [selectedOption, setSelectedOption] = useState(null);
    const [isCorrect, setIsCorrect] = useState(null); // null, true, or false
    const [showExplanation, setShowExplanation] = useState(false);

    // Flow State
    const [lessonFinished, setLessonFinished] = useState(false);
    const [showExitConfirm, setShowExitConfirm] = useState(false);
    const [showInfoPopup, setShowInfoPopup] = useState(false);

    // Load Data
    useEffect(() => {
        const fetchData = async () => {
            try {
                const jsonUrl = `${API_URL}/assets/lessons/json/${lessonId}.json`;
                const res = await axios.get(jsonUrl);

                let exercisesData = [];
                if (res.data.exercises && Array.isArray(res.data.exercises)) {
                    exercisesData = res.data.exercises;
                } else if (Array.isArray(res.data)) {
                    // Fallback if structure is different
                    console.warn("Unexpected JSON structure, looking for exercises array");
                }

                setExercises(exercisesData);
                setLoading(false);
            } catch (err) {
                console.error("Failed to load exercises", err);
                setLoading(false);
            }
        };
        fetchData();
    }, [lessonId]);

    const currentExercise = exercises[currentIdx];

    const handleOptionClick = (option) => {
        if (isCorrect === true) return; // Prevent changing answer after correct

        setSelectedOption(option);

        if (option === currentExercise.risposta_esatta) {
            setIsCorrect(true);
            setShowExplanation(true);
        } else {
            setIsCorrect(false);
        }
    };

    const nextExercise = () => {
        // Reset state for next exercise
        setSelectedOption(null);
        setIsCorrect(null);
        setShowExplanation(false);

        if (currentIdx < exercises.length - 1) {
            setCurrentIdx(prev => prev + 1);
        } else {
            handleCompleteLesson();
        }
    };

    const handleCompleteLesson = async () => {
        setLessonFinished(true);
        const user = JSON.parse(localStorage.getItem('user'));
        const currentLessonId = parseInt(lessonId);
        const currentCheckpoint = user?.checkpoint || 1;

        if (user && currentLessonId === currentCheckpoint) {
            try {
                const res = await updateCheckpoint(user.id_profile, currentCheckpoint + 1);
                localStorage.setItem('user', JSON.stringify({ ...user, checkpoint: res.data.checkpoint }));
            } catch (err) {
                console.error("Failed to update checkpoint", err);
            }
        }
    };

    const handleExit = () => {
        navigate('/');
    };

    // Render Loading
    if (loading) return <div className="loading-container">Loading Exercises...</div>;

    // Render Completion Screen
    if (lessonFinished) {
        return (
            <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                className="completion-screen exercise-completion-container"
            >
                <div style={{ textAlign: 'center' }}>
                    <motion.div
                        initial={{ scale: 0 }}
                        animate={{ scale: 1 }}
                        transition={{ type: "spring", stiffness: 260, damping: 20 }}
                    >
                        <CheckCircle size={100} color="#22c55e" style={{ marginBottom: '2rem' }} />
                    </motion.div>

                    <h1 className="exercise-completion-title">
                        FANTASTIC!
                    </h1>
                    <p className="exercise-completion-subtitle">
                        Lesson Completed
                    </p>

                    <button onClick={handleExit} className="btn-primary exercise-home-btn">
                        <HomeIcon size={24} />
                        Back to Home
                    </button>
                </div>
            </motion.div>
        );
    }

    if (!currentExercise) {
        return (
            <div className="container exercise-empty-container">
                <h2>No exercises found for this lesson.</h2>
                <button className="btn-secondary exercise-back-btn" onClick={() => navigate('/')}>Back</button>
            </div>
        );
    }

    const hasBoard = !!currentExercise.fen;

    return (
        <div className="exercise-page-bg">
            {/* Header with Back and Info */}
            <header className="exercise-header">
                <button
                    className="icon-btn"
                    onClick={() => setShowExitConfirm(true)}
                    title="Exit Lesson"
                >
                    <ArrowLeft size={24} />
                </button>

                <h1 className="lesson-title" style={{ fontSize: '1.2rem', margin: 0, opacity: 0 }}>Exercises</h1>

                <button
                    className="icon-btn"
                    onClick={() => setShowInfoPopup(true)}
                    title="Info"
                >
                    <Info size={24} />
                </button>
            </header>

            <div className="container fade-in-safe exercise-container">

                {/* Progress Bar */}
                <div className="exercise-progress-container">
                    {exercises.map((_, idx) => (
                        <div
                            key={idx}
                            className={`exercise-progress-pill ${idx < currentIdx ? 'completed' : idx === currentIdx ? 'active' : ''}`}
                        />
                    ))}
                </div>

                <div className="exercise-content-wrapper">

                    {/* Header Question */}
                    <div className="exercise-question-header">
                        <h2 className="exercise-question-text">
                            {currentExercise.domanda}
                        </h2>
                    </div>

                    {/* Board Area (Only if FEN exists) */}
                    {hasBoard && (
                        <div className="exercise-board-container">
                            <div className="exercise-board-wrapper">
                                <Chessboard
                                    position={currentExercise.fen}
                                    arePiecesDraggable={false}
                                    customDarkSquareStyle={{ backgroundColor: '#779556' }}
                                    customLightSquareStyle={{ backgroundColor: '#ebecd0' }}
                                    customSquareStyles={
                                        currentExercise.highlights ?
                                            currentExercise.highlights.reduce((acc, square) => ({
                                                ...acc,
                                                [square]: { backgroundColor: 'rgba(255, 215, 0, 0.6)', boxShadow: 'inset 0 0 1px 2px #d4a017' }
                                            }), {}) : {}
                                    }
                                />
                            </div>
                        </div>
                    )}

                    {/* Options Area */}
                    <div className="exercise-options-container">
                        {currentExercise.opzioni.map((opt, i) => {
                            let bg = 'white';
                            let border = '2px solid transparent';
                            let color = 'var(--text-main)';

                            let optionClass = 'exercise-option-btn';
                            if (selectedOption === opt) {
                                if (isCorrect === true) {
                                    optionClass += ' correct';
                                    bg = '#dcfce7';
                                    border = '2px solid #22c55e';
                                    color = '#166534';
                                } else if (isCorrect === false) {
                                    optionClass += ' wrong';
                                    bg = '#fee2e2';
                                    border = '2px solid #ef4444';
                                    color = '#991b1b';
                                } else {
                                    optionClass += ' selected';
                                    bg = '#eff6ff';
                                    border = '2px solid var(--primary)';
                                }
                            } else {
                                border = '2px solid #e2e8f0';
                            }

                            return (
                                <motion.button
                                    key={i}
                                    whileHover={!isCorrect ? { scale: 1.02 } : {}}
                                    whileTap={!isCorrect ? { scale: 0.98 } : {}}
                                    onClick={() => handleOptionClick(opt)}
                                    disabled={isCorrect === true}
                                    className={optionClass}
                                    style={{
                                        background: bg,
                                        border: border,
                                        color: color
                                    }}
                                >
                                    <span>{opt}</span>
                                    {selectedOption === opt && isCorrect === true && <CheckCircle size={20} color="#166534" />}
                                    {selectedOption === opt && isCorrect === false && <AlertCircle size={20} color="#991b1b" />}
                                </motion.button>
                            );
                        })}
                    </div>

                    {/* Feedback / Explanation Area */}
                    <AnimatePresence>
                        {showExplanation && (
                            <motion.div
                                initial={{ opacity: 0, y: 20 }}
                                animate={{ opacity: 1, y: 0 }}
                                exit={{ opacity: 0, y: 20 }}
                                className="exercise-feedback-card"
                            >
                                <h4 className="exercise-feedback-title">
                                    <CheckCircle size={20} /> Correct!
                                </h4>
                                <p className="exercise-feedback-text">
                                    {currentExercise.spiegazione}
                                </p>

                                <button
                                    onClick={nextExercise}
                                    className="btn-primary exercise-next-btn"
                                >
                                    {currentIdx < exercises.length - 1 ? 'Next Question' : 'Finish Lesson'}
                                    <ChevronRight size={20} />
                                </button>
                            </motion.div>
                        )}
                    </AnimatePresence>

                    {/* Retry Hint */}
                    {isCorrect === false && (
                        <motion.p
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            className="exercise-retry-text"
                        >
                            Incorrect, try again!
                        </motion.p>
                    )}

                </div>
            </div>

            {/* Exit Confirmation Modal */}
            <AnimatePresence>
                {showExitConfirm && (
                    <div className="modal-overlay">
                        <motion.div
                            initial={{ scale: 0.9, opacity: 0 }}
                            animate={{ scale: 1, opacity: 1 }}
                            exit={{ scale: 0.9, opacity: 0 }}
                            className="modal-content glass"
                        >
                            <h2 style={{ fontSize: '1.5rem', marginBottom: '1rem' }}>Exit Exercise?</h2>
                            <p style={{ color: 'var(--text-secondary)', marginBottom: '2rem' }}>You will lose your progress.</p>

                            <div className="modal-actions">
                                <button
                                    className="btn-secondary"
                                    onClick={() => setShowExitConfirm(false)}
                                >
                                    Cancel
                                </button>
                                <button
                                    className="btn-primary"
                                    onClick={handleExit}
                                    style={{ background: '#ef4444', border: 'none' }}
                                >
                                    Exit
                                </button>
                            </div>
                        </motion.div>
                    </div>
                )}
            </AnimatePresence>

            {/* Info Popup Modal */}
            <AnimatePresence>
                {showInfoPopup && (
                    <div className="modal-overlay" onClick={() => setShowInfoPopup(false)}>
                        <motion.div
                            initial={{ scale: 0.9, opacity: 0 }}
                            animate={{ scale: 1, opacity: 1 }}
                            exit={{ scale: 0.9, opacity: 0 }}
                            className="info-modal-content"
                            onClick={e => e.stopPropagation()}
                        >
                            <div className="modal-header">
                                <h2 className="modal-title">Exercise Guide</h2>
                                <button className="close-btn" onClick={() => setShowInfoPopup(false)}>
                                    <X size={20} weight="bold" />
                                </button>
                            </div>

                            <div className="modal-body">
                                <div className="guide-section">
                                    <h3><HelpCircle size={24} color="#4F46E5" /> How to play?</h3>

                                    <div className="step-list">
                                        <div className="step-item">
                                            <div className="step-number">1</div>
                                            <div className="step-content">
                                                <h4><Question size={18} weight="fill" style={{ verticalAlign: 'middle', marginRight: '4px', color: '#F59E0B' }} /> Read the Question</h4>
                                                <p style={{ fontSize: '0.9rem', color: '#64748B', marginBottom: '0.5rem' }}>Look carefully at what is asked.</p>
                                            </div>
                                        </div>

                                        <div className="step-item">
                                            <div className="step-number">2</div>
                                            <div className="step-content">
                                                <h4><Eye size={18} weight="fill" style={{ verticalAlign: 'middle', marginRight: '4px', color: '#4F46E5' }} /> Check the Board</h4>
                                                <p style={{ fontSize: '0.9rem', color: '#64748B', marginBottom: '0.5rem' }}>If there is a board, look for <strong>Golden Squares</strong> ✨.</p>
                                            </div>
                                        </div>

                                        <div className="step-item">
                                            <div className="step-number">3</div>
                                            <div className="step-content">
                                                <h4><CheckCircle size={18} style={{ verticalAlign: 'middle', marginRight: '4px', color: '#166534' }} /> Pick the Answer</h4>
                                                <p style={{ fontSize: '0.9rem', color: '#64748B', marginBottom: '0.5rem' }}>Tap the option you think is correct!</p>
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </motion.div>
                    </div>
                )}
            </AnimatePresence>
        </div>
    );
}
