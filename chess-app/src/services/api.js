import axios from 'axios';

export const API_URL = `http://${window.location.hostname}:5000`;

// Levels
export const getLevels = () => axios.get(`${API_URL}/level/`);
export const getLevel = (id) => axios.get(`${API_URL}/level/${id}`);

// Lessons
export const getLessons = () => axios.get(`${API_URL}/lesson/`);
export const getLesson = (id) => axios.get(`${API_URL}/lesson/${id}`);

// Profile
export const updateCheckpoint = (profileId, checkpoint) => axios.put(`${API_URL}/profile/${profileId}/checkpoint`, { checkpoint });
export const login = (data) => axios.post(`${API_URL}/profile/login`, data);

// Tournaments
export const getUpcomingTournaments = (profileId) => axios.get(`${API_URL}/tournament/upcoming`, { params: { id_profile: profileId } });
export const getMyTournaments = (profileId) => axios.get(`${API_URL}/tournament/mine`, { params: { id_profile: profileId } });
export const getPastTournaments = (profileId) => axios.get(`${API_URL}/tournament/past`, { params: { id_profile: profileId } });

export const joinTournament = (id, data) => axios.post(`${API_URL}/tournament/${id}/join`, data);
export const leaveTournament = (id, data) => axios.post(`${API_URL}/tournament/${id}/leave`, data);

// Debug
export const seedTournaments = (profileId) => axios.post(`${API_URL}/tournament/seed`, { id_profile: profileId });
