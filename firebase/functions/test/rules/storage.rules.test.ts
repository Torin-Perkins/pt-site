import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, it } from "vitest";
import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from "@firebase/rules-unit-testing";
import { deleteObject, getBytes, ref, uploadBytes } from "firebase/storage";

let env: RulesTestEnvironment;
const as = (uid: string, role?: string) => env.authenticatedContext(uid, role ? { role } : {}).storage();
const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]);

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: "demo-toro",
    storage: { rules: readFileSync(fileURLToPath(new URL("../../../storage.rules", import.meta.url)), "utf8") },
  });
});
afterAll(() => env.cleanup());

describe("progress photos", () => {
  const path = "progress/client1/c1/front-1.jpg";

  it("the client and coaches upload photos, images only", async () => {
    await assertSucceeds(uploadBytes(ref(as("client1", "client"), path), jpeg, { contentType: "image/jpeg" }));
    await assertFails(uploadBytes(ref(as("client2", "client"), "progress/client1/c1/x.jpg"), jpeg, { contentType: "image/jpeg" }));
    await assertSucceeds(uploadBytes(ref(as("trainer1", "trainer"), "progress/client1/c1/y.jpg"), jpeg, { contentType: "image/jpeg" }));
    await assertFails(uploadBytes(ref(as("trainer1", "trainer"), "progress/client1/c1/y.txt"), new Uint8Array([65]), { contentType: "text/plain" }));
    await assertFails(uploadBytes(ref(as("client1", "client"), "progress/client1/c1/notes.txt"), new Uint8Array([65]), { contentType: "text/plain" }));
  });

  it("the client and coaches can see them; other clients can't", async () => {
    await assertSucceeds(getBytes(ref(as("client1", "client"), path)));
    await assertSucceeds(getBytes(ref(as("trainer1", "trainer"), path)));
    await assertSucceeds(getBytes(ref(as("admin1", "admin"), path)));
    await assertFails(getBytes(ref(as("client2", "client"), path)));
    await assertFails(getBytes(ref(env.unauthenticatedContext().storage(), path)));
  });

  it("nothing outside progress/ is open; the client and coaches delete", async () => {
    await assertFails(uploadBytes(ref(as("client1", "client"), "public/x.jpg"), jpeg, { contentType: "image/jpeg" }));
    await assertFails(deleteObject(ref(as("client2", "client"), path)));
    await assertSucceeds(deleteObject(ref(as("trainer1", "trainer"), "progress/client1/c1/y.jpg")));
    await assertSucceeds(deleteObject(ref(as("client1", "client"), path)));
  });
});
