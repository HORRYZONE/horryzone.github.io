import { WORKS } from './works.js';
export const inRoom = (room) => WORKS.filter((w) => w.room === room);
export const isOpen = (w) => !!w && w.status !== 'ongoing';
export const link = (w) => `#/${w.room}/${w.id}`;
