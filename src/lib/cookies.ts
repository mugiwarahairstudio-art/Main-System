/** Sign-in cookies. Kept apart from auth.ts so src/proxy.ts can use the names without loading the database. */
/** Email and password: opens the dashboard. */
export const PASSWORD_COOKIE = "mhs_session";
/** A 4-digit staff code: opens the POS and nothing else. */
export const CODE_COOKIE = "mhs_pos";
/** Marks a device as an approved till. */
export const TILL_COOKIE = "mhs_till";
