const request = require("supertest");

jest.mock("mongoose", () => {
  const mockSave = jest.fn().mockResolvedValue({});
  const mockCountDocuments = jest.fn().mockResolvedValue(0);
  function MockAttempt() {}
  MockAttempt.prototype.save = mockSave;
  MockAttempt.countDocuments = mockCountDocuments;
  return {
    connect: jest.fn().mockResolvedValue(undefined),
    Schema: jest.fn(function () {
      return this;
    }),
    model: jest.fn(() => MockAttempt),
    __testMocks: { mockSave, mockCountDocuments },
  };
});

const mongoose = require("mongoose");

jest.spyOn(console, "log").mockImplementation(() => {});

const app = require("./server");
const { mockSave, mockCountDocuments } = mongoose.__testMocks;

describe("Safe Browser API", () => {
  beforeEach(() => {
    mockSave.mockClear();
    mockCountDocuments.mockClear();
  });

  describe("POST /blocked", () => {
    it("records a blocked attempt and returns success", async () => {
      const res = await request(app)
        .post("/blocked")
        .send({ url: "https://stripchat.com" })
        .expect("Content-Type", /json/)
        .expect(200);

      expect(res.body).toEqual({ message: "Blocked attempt recorded" });
      expect(mockSave).toHaveBeenCalled();
    });

    it("accepts request with url in body", async () => {
      await request(app)
        .post("/blocked")
        .send({ url: "https://www.xnxx.com/" })
        .expect(200);

      expect(mockSave).toHaveBeenCalled();
    });
  });

  describe("GET /stats", () => {
    it("returns total blocked attempts count", async () => {
      mockCountDocuments.mockResolvedValueOnce(42);

      const res = await request(app)
        .get("/stats")
        .expect("Content-Type", /json/)
        .expect(200);

      expect(res.body).toEqual({ totalBlockedAttempts: 42 });
      expect(mockCountDocuments).toHaveBeenCalled();
    });

    it("returns 0 when no attempts recorded", async () => {
      mockCountDocuments.mockResolvedValueOnce(0);

      const res = await request(app).get("/stats").expect(200);

      expect(res.body).toEqual({ totalBlockedAttempts: 0 });
    });
  });
});
