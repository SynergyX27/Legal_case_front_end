import {Navigate} from '@tanstack/react-router';
// Compatibility for an older index.tsx still importing the demo entry button.
// Crew members must use their real username and password on the normal login page.
export function CrewDemoButton(){return null;}
export function CrewDemoWorkspace(){return <Navigate to="/task-board" replace/>;}
