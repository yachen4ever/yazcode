/** 会话创建入口来源；与遥测解耦，UI/store 用它区分 group/project/session 发起。 */
export type SessionCreateSource = "group" | "project" | "session";
