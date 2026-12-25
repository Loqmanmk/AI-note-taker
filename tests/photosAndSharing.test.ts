import { describe, expect, it, vi } from "vitest";
import { boardPhotoPath } from "../lib/photos";
import { paperType } from "../lib/semester";
import { SHARE_TOKEN_PATTERN, appShareUrl, shareUrl } from "../lib/sharing";
import { removeUserFolder } from "../lib/storageCleanup";

describe("board photos", () => {
  it("are stored flat in the student's own folder, so the folder can be listed and removed", () => {
    expect(boardPhotoPath("user-1", "class-9", "abc")).toBe(
      "user-1/class-9-abc.jpg",
    );
  });
});

describe("share links", () => {
  it("point to the website and to the app", () => {
    expect(
      shareUrl("https://focusnotes.example/", "AbCdEfGhIjKlMnOpQrStUv"),
    ).toBe("https://focusnotes.example/s/AbCdEfGhIjKlMnOpQrStUv");
    expect(appShareUrl("AbCdEfGhIjKlMnOpQrStUv")).toBe(
      "focusnotes://shared/AbCdEfGhIjKlMnOpQrStUv",
    );
  });

  it("only accept long random tokens", () => {
    expect(SHARE_TOKEN_PATTERN.test("AbCdEfGhIjKlMnOpQrSt-_09")).toBe(true);
    expect(SHARE_TOKEN_PATTERN.test("short")).toBe(false);
    expect(
      SHARE_TOKEN_PATTERN.test("AbCdEfGhIjKlMnOpQrStUv'; drop table x"),
    ).toBe(false);
  });
});

describe("past paper files", () => {
  it("use the declared type, or the file name when the phone does not say", () => {
    expect(paperType("application/pdf", "x")).toBe("application/pdf");
    expect(paperType("", "Bac 2024.PDF")).toBe("application/pdf");
    expect(paperType("application/octet-stream", "photo.jpeg")).toBe(
      "image/jpeg",
    );
    expect(paperType("text/html", "page.html")).toBeNull();
    expect(paperType("", "noextension")).toBeNull();
  });
});

describe("deleting a student's folder", () => {
  it("removes every file, page after page, and stops when the folder is empty", async () => {
    let files = Array.from({ length: 1500 }, (_, i) => ({ name: `f${i}.jpg` }));
    const removed: string[] = [];
    const bucket = {
      list: vi.fn(async (_path: string, { limit }: { limit: number }) => ({
        data: files.slice(0, limit),
        error: null,
      })),
      remove: vi.fn(async (paths: string[]) => {
        removed.push(...paths);
        files = files.filter((f) => !paths.includes(`u1/${f.name}`));
        return { error: null };
      }),
    };
    await removeUserFolder(
      { storage: { from: () => bucket } },
      "board-photos",
      "u1",
    );
    expect(removed).toHaveLength(1500);
    expect(removed.every((p) => p.startsWith("u1/"))).toBe(true);
    expect(bucket.list).toHaveBeenCalledTimes(3);
  });
});
