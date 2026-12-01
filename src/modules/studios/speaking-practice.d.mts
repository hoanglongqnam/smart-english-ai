export type SpeakingTask=Readonly<{id:string;title:string;model:string;instruction:string;checklist:readonly string[]}>;
export const speakingTasks:readonly SpeakingTask[];
