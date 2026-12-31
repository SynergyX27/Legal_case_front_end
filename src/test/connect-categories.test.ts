import { describe, expect, it } from "vitest";
import { boardKey, connectCategories, duplicateBoardName, threadsInCategory } from "@/lib/connect-categories";

const boards = [{id:"ga",name:"COX - GA"},{id:"fl",name:"COX - FL"},{id:"empty",name:"COX - AL"}];
const threads = [
  {id:"ga1",kind:"board" as const,board_name:"COX - GA",participant_name:"Alex",unread:2},
  {id:"ga2",kind:"board" as const,board_name:"COX - GA",participant_name:"Morgan"},
  {id:"fl1",kind:"board" as const,board_name:"COX - FL",participant_name:"Alex",unread:1},
  {id:"status",kind:"status" as const},
  {id:"site",kind:"site" as const},
  {id:"walkie",kind:"walkie" as const},
];
describe("Connect board filtering", () => {
  it("keeps regional boards distinct even when participants share a name", () => {
    const categories = connectCategories(threads,boards);
    const ga = categories.find(c=>c.key===boardKey("COX - GA"));
    expect(threadsInCategory(threads,ga).map(t=>t.id)).toEqual(["ga1","ga2"]);
    expect(ga?.unread).toBe(2);
    expect(threadsInCategory(threads,categories.find(c=>c.key===boardKey("COX - FL"))).map(t=>t.id)).toEqual(["fl1"]);
  });
  it("requires explicit selection and exposes empty boards to managers", () => {
    expect(threadsInCategory(threads)).toEqual([]);
    const empty = connectCategories(threads,boards).find(c=>c.key===boardKey("COX - AL"));
    expect(empty?.count).toBe(0);
    expect(threadsInCategory(threads,empty)).toEqual([]);
  });
  it("does not combine system channels with similarly named boards", () => {
    const categories = connectCategories(threads,[...boards,{id:"status-board",name:"Status Notification"}]);
    expect(threadsInCategory(threads,categories.find(c=>c.key==="kind:status")).map(t=>t.id)).toEqual(["status"]);
    expect(threadsInCategory(threads,categories.find(c=>c.key===boardKey("Status Notification")))).toEqual([]);
  });
  it("blocks ambiguous duplicate names, including archived boards and case variants", () => {
    const duplicated=[...boards,{id:"dup",name:"cox - ga",archived_at:"2026-12-31"}];
    expect(duplicateBoardName(" COX - GA ",duplicated,"ga")).toBe(true);
    expect(duplicateBoardName("COX - GA",boards,"ga")).toBe(false);
    const ga=connectCategories(threads,duplicated).find(c=>c.key===boardKey("COX - GA"));
    expect(ga?.ambiguous).toBe(true);
    expect(threadsInCategory(threads,ga)).toEqual([]);
  });
  it("uses only returned authorized threads when no admin catalog is available", () => {
    expect(connectCategories([threads[0]]).map(c=>c.name)).toEqual(["COX - GA"]);
    expect(connectCategories([{kind:"board",board_name:null}])).toEqual([]);
  });
});
