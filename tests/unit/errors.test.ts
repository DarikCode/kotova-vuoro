import { describe, expect, it } from "vitest";
import { callbackError } from "@/lib/errors";

describe("callbackError", () => {
  it("is null without an error", () => {
    expect(callbackError("?code=abc", "")).toBeNull();
  });
  it("knows an address without an invitation", () => {
    expect(
      callbackError("?error=server_error&error_description=This+email+address+has+not+been+invited+to+Vuorokone.", ""),
    ).toBe("notInvited");
  });
  it("knows a sign-in cancelled at Google or X", () => {
    expect(callbackError("", "#error=access_denied&error_description=User+denied")).toBe("cancelled");
  });
  it("calls a used or expired email link a failure, not a cancel", () => {
    expect(callbackError("", "#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired")).toBe("failed");
  });
  it("calls anything else a failure", () => {
    expect(callbackError("?error=invalid_request", "")).toBe("failed");
    expect(callbackError("", "#error_description=Email+link+is+invalid")).toBe("failed");
  });
});
