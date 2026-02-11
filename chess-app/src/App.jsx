import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import Home from './pages/Home';
import Lesson from './pages/Lesson';
import Exercise from './pages/Exercise';
import Login from './pages/Login';
import Tournaments from './pages/Tournaments';
import TournamentList from './pages/TournamentList';
import TournamentLobby from './pages/TournamentLobby';
import TournamentMatch from './pages/TournamentMatch';
import TournamentPlay from './pages/TournamentPlay';
import SessionManager from './components/SessionManager';
import Profile from './pages/Profile';
import IntroLevel from './pages/IntroLevel';
import BossLevel from './pages/BossLevel';
import Index from './pages/Index';
import MobileGuard from './components/MobileGuard';

const PrivateRoute = ({ children }) => {
    let user = null;
    try {
        user = JSON.parse(localStorage.getItem('user'));
    } catch (e) {
        localStorage.removeItem('user');
    }
    return user ? children : <Navigate to="/login" />;
};

export default function App() {
    return (
        <BrowserRouter>
            <MobileGuard>
                <SessionManager />
                <Routes>
                    <Route path="/login" element={<Login />} />
                    <Route path="/" element={
                        <PrivateRoute>
                            <Home />
                        </PrivateRoute>
                    } />
                    <Route path="/profile" element={
                        <PrivateRoute>
                            <Profile />
                        </PrivateRoute>
                    } />
                    <Route path="/lesson/:id" element={
                        <PrivateRoute>
                            <Lesson />
                        </PrivateRoute>
                    } />
                    <Route path="/lesson/:lessonId/play" element={
                        <PrivateRoute>
                            <Exercise />
                        </PrivateRoute>
                    } />
                    <Route path="/level/:id/intro" element={
                        <PrivateRoute>
                            <IntroLevel />
                        </PrivateRoute>
                    } />
                    <Route path="/index" element={
                        <PrivateRoute>
                            <Index />
                        </PrivateRoute>
                    } />
                    <Route path="/boss/:id" element={
                        <PrivateRoute>
                            <BossLevel />
                        </PrivateRoute>
                    } />

                    <Route path="/tournaments" element={
                        <PrivateRoute>
                            <Tournaments />
                        </PrivateRoute>
                    } />
                    <Route path="/tournaments/list/:type" element={
                        <PrivateRoute>
                            <TournamentList />
                        </PrivateRoute>
                    } />
                    <Route path="/tournament/room/:id" element={
                        <PrivateRoute>
                            <TournamentLobby />
                        </PrivateRoute>
                    } />
                    <Route path="/tournament/room/:id/play" element={
                        <PrivateRoute>
                            <TournamentMatch />
                        </PrivateRoute>
                    } />
                    <Route path="/tournament/:id/play" element={
                        <PrivateRoute>
                            <TournamentPlay />
                        </PrivateRoute>
                    } />
                </Routes>
            </MobileGuard>
        </BrowserRouter>
    );
}
