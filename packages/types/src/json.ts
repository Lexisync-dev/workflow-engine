export type Json =
  null | boolean | number | string | Json[] | { [key: string]: Json };
export type Outputs = Record<string, Json>;
export type JsonObject = { [key: string]: Json };
export type JsonValue = Json;
