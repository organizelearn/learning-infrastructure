// Runs inside learning-platform through tsx, against a throwaway database only.
//   seed     fills a library, answers lessons and signs in, so there is something that must not leak
//   answer   sends the first --count queued answers
//   check    sends all of them twice and reports what the database holds
import { readFileSync, writeFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

async function main() {
  const [mode, stateFile, count] = process.argv.slice(2);
  const owner = process.env.STUDY_OWNER_ID!;
  if (process.env.STUDY_REHEARSAL !== "1" || !owner) throw Error("Chỉ chạy từ rehearse-backup-restore.mjs.");
  const load = (file: string) => import(pathToFileURL(join(process.cwd(), file)).href);
  const { getDbUnfiltered } = await load("lib/db.ts");
  const { catalogFor, historyFor, submit } = await load("lib/study/store.ts");
  const { submission } = await load("lib/study/logic.ts");
  const db = getDbUnfiltered();
  const actor = { demo: false as const, owner };

  if (mode === "seed") {
    const { storage } = await load("lib/storage/index.ts");
    const { savePersonal } = await load("lib/study/personal-store.ts");
    const { auth } = await load("lib/auth.ts");
    const [live, gone, tag, shelf] = Array.from({ length: 4 }, () => randomUUID());
    const files = [
      [`items/${live}.pdf`, Buffer.concat([Buffer.from("%PDF-1.4\n"), Buffer.from(Array.from({ length: 300_000 }, (_, i) => (i * 7) % 256))])],
      [`items/${gone}.txt`, Buffer.from("Tệp đang ở trong thùng rác\n")],
    ] as const;
    for (const [key, bytes] of files) await storage().write(key, bytes);
    await db.item.create({ data: {
      id: live, type: "document", title: "Đề luyện có dấu", description: "Mô tả", storageKey: files[0][0], mime: "application/pdf",
      size: files[0][1].length, favorite: true, progressCurrent: 3, progressTotal: 10, lastOpenedAt: new Date(), meta: { a: [1, null, "ă"] },
    } });
    await db.item.create({ data: { id: gone, type: "document", title: "Đã xóa mềm", storageKey: files[1][0], size: files[1][1].length, deletedAt: new Date() } });
    await db.tag.create({ data: { id: tag, name: "ngữ pháp", color: "#0e6b57" } });
    await db.itemTag.create({ data: { itemId: live, tagId: tag } });
    await db.collection.create({ data: { id: shelf, name: "Kệ thi", description: "Bộ thử" } });
    await db.collectionItem.create({ data: { collectionId: shelf, itemId: live, order: 2 } });
    for (const [itemId, deletedAt] of [[live, null], [live, new Date()], [gone, null]] as const)
      await db.note.create({ data: { id: randomUUID(), itemId, content: { type: "doc", content: [] }, contentText: "Ghi chú đời thường 你好", anchor: { page: 3 }, deletedAt } });
    await db.item.create({ data: { id: randomUUID(), type: "board", title: "Bản đồ", board: { create: {
      id: randomUUID(), nodes: [{ id: randomUUID(), type: "stickyNode", position: { x: 1.5, y: -2 }, data: { label: "Ý", color: "pink" } }], edges: [],
    } } } });
    await savePersonal(actor, { op: "words", id: randomUUID(), rows: [
      { key: randomUUID(), value: { lang: "en", term: "bank", meaning: "ngân hàng" } },
      { key: randomUUID(), value: { lang: "en", term: "bank", meaning: "bờ sông" } },
    ] });
    await savePersonal(actor, { op: "note", id: randomUUID(), baseVersion: 0, key: randomUUID(),
      value: { title: "Sổ tay", body: "Nội dung", tags: ["ôn"], pinned: true, links: [] } });

    const catalog = await catalogFor(actor);
    const topics = catalog.entries.map((e: { lesson: { item: { id: string } } }) => e.lesson.item.id);
    const send = (body: object) => submit(actor, submission.parse({ digest: catalog.digest, ...body }));
    for (const topicId of topics) await send({ id: randomUUID(), topicId, kind: "complete" });
    const tested = catalog.entries.find((e: { lesson: { question?: unknown } }) => e.lesson.question);
    if (tested) await send({ id: randomUUID(), topicId: tested.lesson.item.id, kind: "quiz", response: tested.lesson.question.choices[0] });

    // Ten card reviews written while offline. None is sent yet.
    const card = catalog.entries.find((e: { lesson: { card?: unknown } }) => e.lesson.card)?.lesson.item.id ?? topics[0];
    const start = Date.now() - 3_600_000;
    const queue = Array.from({ length: 10 }, (_, i) => ({
      id: randomUUID(), topicId: card, digest: catalog.digest, kind: "recall",
      response: i % 3 ? "remember" : "forget", occurredAt: new Date(start + i * 60_000).toISOString(),
    }));
    await auth.api.signInEmail({ body: { email: process.env.SEED_EMAIL!, password: process.env.SEED_PASSWORD! } });
    const [session, account] = [await db.session.findFirstOrThrow(), await db.account.findFirstOrThrow()];
    writeFileSync(stateFile, JSON.stringify({
      queue, before: (await historyFor(actor)).length, topics: topics.length,
      secrets: [session.token, account.password, process.env.SEED_EMAIL, process.env.SEED_PASSWORD, process.env.BETTER_AUTH_SECRET],
    }));
  } else {
    const { queue } = JSON.parse(readFileSync(stateFile, "utf8"));
    const send = async (list: object[]) => { for (const body of list) await submit(actor, submission.parse(body)); };
    await send(mode === "answer" ? queue.slice(0, Number(count)) : queue);
    if (mode === "check") await send(queue);
    const events = await historyFor(actor);
    const ids = new Set(queue.map((q: { id: string }) => q.id));
    console.log(JSON.stringify({ events: events.length, queued: events.filter((e: { id: string }) => ids.has(e.id)).length }));
  }
  await db.$disconnect();
}
main().then(() => process.exit(0), (error) => { console.error(error); process.exit(1); });
