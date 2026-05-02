/**
 * Tests for POST /upload
 * AWS S3 is mocked — no real credentials needed.
 */

const request = require("supertest");
const path = require("path");
const { S3Client, PutObjectCommand } = require("@aws-sdk/client-s3");

// ── Mock AWS SDK ─────────────────────────────────────────────────────────────
jest.mock("@aws-sdk/client-s3", () => {
  const mockSend = jest.fn().mockResolvedValue({});
  return {
    S3Client: jest.fn().mockImplementation(() => ({ send: mockSend })),
    PutObjectCommand: jest.fn(),
    __mockSend: mockSend,
  };
});

const app = require("../src/server");

// Helper: create a minimal PNG buffer (1×1 pixel)
function fakePngBuffer() {
  return Buffer.from(
    "89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000a49444154789c6260000000020001e221bc330000000049454e44ae426082",
    "hex"
  );
}

describe("GET /health", () => {
  it("returns 200 with status ok", async () => {
    const res = await request(app).get("/health");
    expect(res.status).toBe(200);
    expect(res.body.status).toBe("ok");
  });
});

describe("POST /upload", () => {
  it("returns 400 when no file is attached", async () => {
    const res = await request(app).post("/upload");
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/no image/i);
  });

  it("returns 400 for a non-image file (txt)", async () => {
    const res = await request(app)
      .post("/upload")
      .attach("image", Buffer.from("hello"), {
        filename: "test.txt",
        contentType: "text/plain",
      });
    expect(res.status).toBe(400);
  });

  it("returns 413 when file exceeds 2 MB", async () => {
    const bigBuffer = Buffer.alloc(3 * 1024 * 1024); // 3 MB
    const res = await request(app)
      .post("/upload")
      .attach("image", bigBuffer, {
        filename: "big.jpg",
        contentType: "image/jpeg",
      });
    expect(res.status).toBe(413);
  });

  it("uploads a valid PNG and returns a S3 URL", async () => {
    const res = await request(app)
      .post("/upload")
      .attach("image", fakePngBuffer(), {
        filename: "test.png",
        contentType: "image/png",
      });

    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty("url");
    expect(res.body.url).toMatch(/^https:\/\/.+\.s3\.amazonaws\.com\/.+\.png$/);
  });

  it("uploads a valid JPEG and returns a S3 URL", async () => {
    const res = await request(app)
      .post("/upload")
      .attach("image", fakePngBuffer(), {
        filename: "photo.jpg",
        contentType: "image/jpeg",
      });

    expect(res.status).toBe(200);
    expect(res.body.url).toContain(".jpg");
  });

  it("generates a unique key on each upload", async () => {
    const upload = () =>
      request(app)
        .post("/upload")
        .attach("image", fakePngBuffer(), {
          filename: "img.png",
          contentType: "image/png",
        });

    const [r1, r2] = await Promise.all([upload(), upload()]);
    expect(r1.body.url).not.toBe(r2.body.url);
  });
});
