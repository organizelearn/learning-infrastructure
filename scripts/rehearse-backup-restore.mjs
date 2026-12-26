// Rehearses TC-03 and TC-17 on two throwaway PostgreSQL 17 servers. Never connects to a real database.
//   node scripts/rehearse-backup-restore.mjs                      starts two postgres:17 containers
//   node scripts/rehearse-backup-restore.mjs --pg-bin <folder>    uses initdb and postgres from that folder instead
// Needs learning-platform with node_modules, and kowledge-base, next to this repo or given by --platform and --content.
import { execFileSync, spawn, spawnSync } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

const here = dirname(fileURLToPath(import.meta.url));
const infra = dirname(here);
const { values } = parseArgs({ options: {
  platform: { type: "string", default: join(infra, "../learning-platform") },
  content: { type: "string", default: join(infra, "../kowledge-base") },
  out: { type: "string", default: join(infra, "evaluations/rehearsals") },
  scope: { type: "string", multiple: true, default: ["content/languages/zh/hsk/01"] },
  "pg-bin": { type: "string" },
  image: { type: "string", default: "postgres:17" },
} });
const platform = resolve(values.platform);
const content = resolve(values.content);
const pgBin = values["pg-bin"] && resolve(values["pg-bin"]);
const { Client, escapeLiteral, escapeIdentifier } = createRequire(join(platform, "package.json"))("pg");

const stamp = new Date().toISOString().slice(0, 19).replaceAll(":", "-");
const work = mkdtempSync(join(tmpdir(), "study-rehearsal-"));
const secret = () => randomBytes(24).toString("hex");
const steps = [];
const closing = [];
const facts = {};

async function step(name, work) {
  const start = performance.now();
  try {
    const detail = await work();
    steps.push({ name, ok: true, ms: performance.now() - start, detail: detail ?? "" });
    console.log("ĐẠT  " + name + (detail ? " · " + detail : ""));
  } catch (error) {
    steps.push({ name, ok: false, ms: performance.now() - start, detail: error.message.split("\n")[0] });
    throw error;
  }
}
const must = (condition, message) => { if (!condition) throw Error(message); };
const git = (repo, ...args) => execFileSync("git", ["-C", repo, ...args], { encoding: "utf8" }).trim();
const commitOf = (repo) => git(repo, "rev-parse", "--short", "HEAD") + (git(repo, "status", "--porcelain") ? " có sửa chưa commit" : "");

// ---------- servers
const freePort = () => new Promise((done) => {
  const probe = createServer().listen(0, "127.0.0.1", () => {
    const { port } = probe.address();
    probe.close(() => done(port));
  });
});
async function connect(url, tries = 1) {
  for (;;) {
    const client = new Client({ connectionString: url });
    client.on("error", () => {});
    try { await client.connect(); return client; } catch (error) {
      await client.end().catch(() => {});
      if (--tries < 1) throw error;
      await new Promise((r) => setTimeout(r, 500));
    }
  }
}
async function withDb(url, work) {
  const client = await connect(url);
  try { return await work(client); } finally { await client.end(); }
}
// What psql does with init.sql, for a server that comes without psql.
function likePsql(file, env, db) {
  const vars = {};
  const lines = readFileSync(file, "utf8").split(/\r?\n/).filter((line) => {
    const found = /^\\getenv (\w+) (\w+)/.exec(line);
    if (found) vars[found[1]] = env[found[2]];
    return !line.startsWith("\\");
  });
  return lines.join("\n").replace(/:'(\w+)'/g, (_, v) => escapeLiteral(vars[v])).replaceAll(':"DBNAME"', escapeIdentifier(db));
}
async function startServer(name) {
  const port = await freePort();
  const passwords = { POSTGRES_PASSWORD: secret(), STUDY_MIGRATOR_PASSWORD: secret(), STUDY_RUNTIME_PASSWORD: secret() };
  const url = (role, password) => `postgresql://${role}:${password}@127.0.0.1:${port}/study`;
  const admin = url("postgres", passwords.POSTGRES_PASSWORD);
  const init = join(infra, "docker/postgres/init.sql");
  if (pgBin) {
    const data = join(work, "pg-" + name);
    const passwordFile = join(work, name + ".pw");
    writeFileSync(passwordFile, passwords.POSTGRES_PASSWORD);
    const exe = (tool) => join(pgBin, tool + (process.platform === "win32" ? ".exe" : ""));
    execFileSync(exe("initdb"), ["-D", data, "-U", "postgres", "-A", "scram-sha-256", "--pwfile", passwordFile, "-E", "UTF8", "--locale=C"], { stdio: "ignore" });
    const server = spawn(exe("postgres"), ["-D", data, "-p", String(port), "-c", "listen_addresses=127.0.0.1"], { stdio: "ignore" });
    const over = new Promise((done) => server.on("exit", done));
    closing.push(async () => { server.kill(); await over; });
    const first = await connect(admin.replace(/study$/, "postgres"), 60);
    await first.query("CREATE DATABASE study");
    await first.end();
    await withDb(admin, (db) => db.query(likePsql(init, passwords, "study")));
  } else {
    const container = "study-rehearsal-" + name + "-" + randomBytes(4).toString("hex");
    execFileSync("docker", ["run", "-d", "--rm", "--name", container, "-p", `127.0.0.1:${port}:5432`,
      ...Object.keys(passwords).flatMap((key) => ["-e", key]), "-e", "POSTGRES_DB=study",
      "-v", init + ":/docker-entrypoint-initdb.d/init.sql:ro", values.image], { stdio: ["ignore", "ignore", "inherit"], env: { ...process.env, ...passwords } });
    closing.push(() => execFileSync("docker", ["rm", "-f", container], { stdio: "ignore" }));
    await (await connect(admin, 120)).end();
  }
  const runtime = url("runtime", passwords.STUDY_RUNTIME_PASSWORD);
  const migrator = url("migrator", passwords.STUDY_MIGRATOR_PASSWORD);
  // Every value is set here, so a .env in learning-platform can never reach these commands.
  const env = {
    DATABASE_URL: runtime, DIRECT_URL: migrator, STUDY_OWNER_ID: "", STUDY_REHEARSAL: "1",
    BETTER_AUTH_SECRET: secret(), BETTER_AUTH_URL: "http://localhost:3000",
    SEED_EMAIL: name + "-" + randomBytes(4).toString("hex") + "@example.test", SEED_PASSWORD: secret(),
    STUDY_TIMEZONE: "Asia/Ho_Chi_Minh", STUDY_DB_LIMIT_MB: "1024", STUDY_FILES_LIMIT_MB: "1024",
    STORAGE_DRIVER: "local", STUDY_TEST_FILES: "trial-" + randomBytes(12).toString("hex"),
    R2_ACCOUNT_ID: "", R2_ACCESS_KEY_ID: "", R2_SECRET_ACCESS_KEY: "", R2_BUCKET: "", STUDY_CONTENT_ROOT: join(work, "content"),
  };
  const files = join(platform, ".storage", env.STUDY_TEST_FILES);
  closing.push(() => rmSync(files, { recursive: true, force: true }));
  return { name, admin, runtime, migrator, env, files, passwords };
}

// ---------- learning-platform commands, the same ones npm run calls
function app(server, args, fails = false) {
  const result = spawnSync(process.execPath, args, { cwd: platform, encoding: "utf8", env: { ...process.env, ...server.env }, maxBuffer: 1 << 26 });
  const output = (result.stdout ?? "") + (result.stderr ?? "");
  if ((result.status !== 0) !== fails) throw Error((fails ? "Lệnh đáng lẽ phải bị từ chối: " : "Lệnh lỗi: ") + args.slice(1).join(" ") + "\n" + output.slice(-3000));
  return output;
}
const tsx = (server, script, args = [], fails = false) => app(server, [join(platform, "node_modules/tsx/dist/cli.mjs"), script, ...args], fails);
const prisma = (server, ...args) => app(server, [join(platform, "node_modules/prisma/build/index.js"), ...args]);
const data = (server, ...args) => tsx(server, join(here, "rehearsal-data.ts"), args);

async function prepare(server) {
  prisma(server, "migrate", "deploy");
  prisma(server, "db", "execute", "--file", join(infra, "docker/postgres/after-migrate.sql"));
  server.env.STUDY_OWNER_ID = /STUDY_OWNER_ID thành (\S+)/.exec(tsx(server, "scripts/seed-account.ts"))?.[1] ?? "";
  must(server.env.STUDY_OWNER_ID, "Không đọc được mã chủ sau khi seed.");
}
const refused = async (db, sql) => db.query(sql).then(() => false, (error) => error.code === "42501");
async function rows(server) {
  return withDb(server.admin, async (db) => {
    const { rows: tables } = await db.query("SELECT tablename FROM pg_tables WHERE schemaname = 'public' ORDER BY 1");
    const all = {};
    for (const { tablename } of tables) {
      const { rows: list } = await db.query(`SELECT to_jsonb(t) AS row FROM ${escapeIdentifier(tablename)} t`);
      all[tablename] = list.map(({ row }) => JSON.stringify(row).replaceAll(server.env.STUDY_OWNER_ID, "<chủ>")).sort();
    }
    return all;
  });
}
const walk = (root, dir = "") => readdirSync(join(root, dir), { withFileTypes: true }).flatMap((entry) => {
  const name = dir ? dir + "/" + entry.name : entry.name;
  return entry.isDirectory() ? walk(root, name) : [name];
});
const hash = (file) => createHash("sha256").update(readFileSync(file)).digest("hex");
const ACCOUNT_TABLES = /^(user|session|account|verification|ratelimit|_prisma_migrations)$/i;

async function main() {
  must(existsSync(join(platform, "node_modules")), "Chạy npm ci trong learning-platform trước.");
  facts.commits = { "learning-platform": commitOf(platform), "kowledge-base": commitOf(content), "learning-infrastructure": commitOf(infra) };
  const backup = join(work, "backup"), state = join(work, "state.json");
  let a, b, before, manifest, seeded;

  await step("Bản nội dung thử", async () => {
    // A clone, published only here. The real files keep their status.
    const root = join(work, "content");
    execFileSync("git", ["clone", "-q", "--no-hardlinks", content, root]);
    for (const scope of values.scope) execFileSync(process.execPath, ["scripts/promote-scope.mjs", "--scope", scope, "--apply"], { cwd: root });
    if (git(root, "status", "--porcelain"))
      git(root, "-c", "user.name=rehearsal", "-c", "user.email=rehearsal@example.test", "commit", "-qam", "rehearsal");
    return values.scope.join(", ");
  });
  await step("Kho A · PostgreSQL mới, migration, chủ tài khoản", async () => {
    a = await startServer("a");
    await prepare(a);
    facts.engine = await withDb(a.admin, async (db) => (await db.query("SHOW server_version")).rows[0].server_version);
    facts.migrations = await withDb(a.admin, async (db) => (await db.query('SELECT migration_name AS n FROM "_prisma_migrations" ORDER BY 1')).rows.map((r) => r.n));
    return "PostgreSQL " + facts.engine + ", " + facts.migrations.length + " migration";
  });
  await step("Tài khoản runtime chỉ đọc ghi dòng", () => withDb(a.runtime, async (db) => {
    for (const sql of ['CREATE TABLE x (id int)', 'DROP TABLE "Item"', 'ALTER TABLE "Item" ADD COLUMN x int', 'TRUNCATE "Item"',
      'SELECT * FROM "_prisma_migrations"', "CREATE ROLE x", "CREATE SCHEMA x"])
      must(await refused(db, sql), "runtime vẫn chạy được: " + sql);
    const { rows: [found] } = await db.query("SELECT unaccent('Tiếng Việt') AS plain, similarity('hang doi', 'hàng đợi') AS near, pg_database_size(current_database()) AS size");
    must(found.plain === "Tieng Viet" && found.size > 0, "unaccent, pg_trgm hoặc số đo dung lượng không chạy.");
    return "7 lệnh bị từ chối, unaccent và pg_trgm chạy";
  }));
  await step("Lọc xóa mềm trên PostgreSQL thật", () => void must(/All soft-delete assertions passed/.test(tsx(a, "scripts/verify-soft-delete.ts")), "verify:soft-delete không đạt."));
  await step("Công bố nội dung", async () => {
    for (const scope of values.scope) {
      const batch = /Mã lô (\S+)/.exec(tsx(a, "scripts/study-content.ts", ["--scope", scope]))?.[1];
      must(batch, "Không đọc được mã lô.");
      must(/Đã công bố bản/.test(tsx(a, "scripts/study-content.ts", ["--publish", "--scope", scope, batch])), "Chưa công bố được " + scope);
      must(/0 mới/i.test(tsx(a, "scripts/study-content.ts", ["--scope", scope])), "Nhập lại vẫn thấy bài mới.");
    }
  });
  await step("Dữ liệu mẫu, lượt học và một phiên đăng nhập", async () => {
    data(a, "seed", state);
    seeded = JSON.parse(readFileSync(state, "utf8"));
    before = await rows(a);
    return seeded.topics + " bài, " + seeded.before + " lượt học";
  });
  await step("Xuất bản sao", async () => {
    tsx(a, "scripts/export.ts", [backup]);
    manifest = JSON.parse(readFileSync(join(backup, "manifest.json"), "utf8"));
    facts.manifest = hash(join(backup, "manifest.json"));
    return manifest.files.length + " tệp";
  });
  await step("Manifest khớp từng tệp", async () => {
    const present = walk(backup).filter((f) => f !== "manifest.json").sort();
    must(JSON.stringify(present) === JSON.stringify(manifest.files.map((f) => f.path).sort()), "Danh sách tệp lệch manifest.");
    for (const file of manifest.files) must(hash(join(backup, file.path)) === file.sha256, "Sai mã đối chiếu " + file.path);
    must(!manifest.missing.length, "Bản sao thiếu tệp đã tải lên.");
  });
  await step("Bản sao không chứa phiên, mật khẩu, email hay khóa", async () => {
    const secrets = [...seeded.secrets, ...Object.values(a.passwords)];
    must(secrets.length === 8 && secrets.every((s) => typeof s === "string" && s.length > 9), "Bộ bí mật dùng để dò chưa đủ.");
    for (const name of walk(backup)) {
      must(!ACCOUNT_TABLES.test(name.split("/").pop().replace(/\..*$/, "")), "Bản sao có bảng tài khoản " + name);
      const text = readFileSync(join(backup, name), "latin1");
      for (const s of secrets) must(!text.includes(s), "Lộ bí mật trong " + name);
    }
    return "dò " + secrets.length + " chuỗi trên mọi tệp";
  });
  await step("TC-17 · 4 trong 10 lượt chờ được nhận sau khi sao", async () => {
    must(JSON.parse(data(a, "answer", state, "4").trim().split("\n").pop()).queued === 4, "Kho A không nhận đủ 4 lượt.");
  });

  const clock = performance.now();
  await step("Kho B · PostgreSQL mới, migration, chủ mới", async () => { b = await startServer("b"); await prepare(b); });
  await step("Bản hỏng bị chặn, kho B vẫn trống", async () => {
    const paused = performance.now();
    for (const [name, damage] of [
      ["thiếu tệp", (root) => rmSync(join(root, manifest.files.find((f) => f.path.startsWith("files/")).path))],
      ["đổi một byte", (root) => {
        const file = join(root, manifest.files.find((f) => f.path.startsWith("files/")).path);
        const bytes = readFileSync(file);
        bytes[0] ^= 1;
        writeFileSync(file, bytes);
      }],
    ]) {
      const root = mkdtempSync(join(work, "bad-"));
      cpSync(backup, root, { recursive: true });
      damage(root);
      tsx(b, "scripts/restore.ts", [root, "--apply"], true);
      const left = await rows(b);
      must(!left.Item.length && !left.StudyEvent.length, "Bản " + name + " vẫn ghi vào kho B.");
    }
    facts.aside = performance.now() - paused;
  });
  await step("Khôi phục vào kho B", () => void tsx(b, "scripts/restore.ts", [backup, "--apply"]));
  await step("So từng dòng của mọi bảng", async () => {
    const after = await rows(b);
    facts.tables = [];
    for (const name of Object.keys(before)) {
      if (ACCOUNT_TABLES.test(name)) continue;
      const same = JSON.stringify(before[name]) === JSON.stringify(after[name]);
      facts.tables.push({ name, a: before[name].length, b: after[name].length, same });
      must(before[name].length, "Bảng " + name + " không có dữ liệu mẫu để so.");
      must(same, "Bảng " + name + " lệch sau khôi phục.");
    }
    must(!after.Session?.length && !after.session?.length, "Phiên cũ sang được kho B.");
    return facts.tables.length + " bảng giống nhau";
  });
  await step("So tệp đính kèm", async () => {
    const files = manifest.files.filter((f) => f.path.startsWith("files/"));
    for (const f of files) must(hash(join(b.files, f.path.slice(6))) === f.sha256, "Tệp lệch " + f.path);
    return files.length + " tệp";
  });
  facts.rto = (performance.now() - clock - facts.aside) / 1000;
  await step("TC-17 · Phát lại 10 lượt hai lần, còn đúng 10 mã", async () => {
    const result = JSON.parse(data(b, "check", state).trim().split("\n").pop());
    must(result.queued === 10 && result.events === seeded.before + 10, "Số lượt sau phát lại sai: " + JSON.stringify(result));
  });
}

function report(error) {
  mkdirSync(values.out, { recursive: true });
  const file = join(values.out, stamp + ".md");
  const seconds = (ms) => (ms / 1000).toFixed(1) + " giây";
  writeFileSync(file, [
    "# Diễn tập sao lưu và khôi phục " + stamp.slice(0, 10), "",
    "**Kết quả · " + (error ? "Chưa đạt" : "Đạt") + ".** Dữ liệu giả trên hai máy chủ PostgreSQL tạm, đã xóa sau khi chạy.", "",
    "| Mục | Giá trị |", "| --- | --- |",
    "| Lúc chạy | " + stamp.replace("T", " ") + " UTC |",
    "| Máy chủ | PostgreSQL " + (facts.engine ?? "chưa rõ") + ", " + (pgBin ? "bản chạy trực tiếp" : "container " + values.image) + " |",
    ...Object.entries(facts.commits ?? {}).map(([repo, id]) => "| Commit " + repo + " | " + id + " |"),
    "| Migration | " + (facts.migrations ?? []).join(", ") + " |",
    "| SHA-256 của manifest | " + (facts.manifest ?? "chưa có") + " |",
    "| RTO đo được | " + (facts.rto ? facts.rto.toFixed(1) + " giây, từ lúc tạo máy chủ mới tới khi so xong" : "chưa có") + " |", "",
    "RTO này chỉ đúng với bộ mẫu nhỏ trên máy chạy diễn tập. Cần đo lại với dữ liệu thật trên dịch vụ đã chọn.", "",
    "## Các bước", "", "| Bước | Kết quả | Thời gian | Ghi nhận |", "| --- | --- | --- | --- |",
    ...steps.map((s) => `| ${s.name} | ${s.ok ? "Đạt" : "Lỗi"} | ${seconds(s.ms)} | ${s.detail.replaceAll("|", "/")} |`), "",
    ...(facts.tables ? ["## Số dòng từng bảng", "", "| Bảng | Kho A | Kho B | Nội dung |", "| --- | --- | --- | --- |",
      ...facts.tables.map((t) => `| ${t.name} | ${t.a} | ${t.b} | ${t.same ? "Giống" : "Lệch"} |`), ""] : []),
  ].join("\n"));
  return file;
}

let failure;
try { await main(); } catch (error) { failure = error; }
for (const close of closing.reverse()) try { await close(); } catch (error) { console.error("Chưa dọn hết: " + error.message); }
try { rmSync(work, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 }); } catch { console.error("Còn thư mục tạm " + work); }
console.log("Biên bản " + report(failure));
if (failure) { console.error(failure.message); process.exitCode = 1; }
else console.log("Diễn tập đạt, RTO " + facts.rto.toFixed(1) + " giây.");
