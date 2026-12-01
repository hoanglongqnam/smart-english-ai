// Local synthetic presentation gate only. Never a source of authorization.
// The authenticated Mission page must resolve its existing server state first.
export function missionWorldEnabled(env={}){
 return env.ENABLE_WORLD_LAB==='1'&&env.ENABLE_MISSION_WORLD_LAB==='1'&&!env.VERCEL;
}
