export const CLIENT = {
    JOIN: 'JOIN',
    CHAT: 'CHAT',
    TYPING: 'TYPING',
    SKIP: 'SKIP',
    LEAVE: 'LEAVE'
};

export const SERVER = {
    QUEUED: 'QUEUED',
    PAIRED: 'PAIRED',
    CHAT: 'CHAT',
    TYPING: 'TYPING',
    PARTNER_LEFT: 'PARTNER_LEFT',
    ERROR: 'ERROR'
}


export const ERROR_CODES = {
    INVALID_MESSAGE: 'INVALID_MESSAGE',
    INVALID_NICKNAME: 'INVALID_NICKNAME',
    NOT_PAIRED: 'NOT_PAIRED',
    ALREADY_JOINED: 'ALREADY_JOINED',
    RATE_LIMITED: 'RATE_LIMITED'
}

export const ADMIN = {
  SNAPSHOT: 'SNAPSHOT',          // server → admin, on connect: full state
  USER_JOINED: 'USER_JOINED',     // a new user connected and JOINed
  USER_LEFT: 'USER_LEFT',         // a user disconnected
  PAIR_FORMED: 'PAIR_FORMED',     // two users got paired
  PAIR_ENDED: 'PAIR_ENDED',       // a pair broke up (skip or disconnect)
  CHAT_MESSAGE: 'CHAT_MESSAGE',   // forward of any chat message between any pair
};