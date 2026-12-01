// The only file under api/: Vercel turns every file in this folder into its own function, so the router and
// its routes live in ../server and this entry only re-exports the method handlers.
export { DELETE, GET, PATCH, POST, PUT } from '../server/app.js';
