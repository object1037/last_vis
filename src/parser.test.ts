import { describe, expect, it } from "vitest";
import { parseLastOutput } from "./parser";

describe("parseLastOutput", () => {
	it("parses multi-day durations like (3+07:01)", () => {
		const sessions = parseLastOutput(
			"hoge pts/1  huga.com Mon Mar 2 23:59 - 07:00 (3+07:01)",
		);

		expect(sessions).toHaveLength(1);
		expect(sessions[0].duration).toBe("3+07:01");
		expect(
			(sessions[0].endDate.getTime() - sessions[0].startDate.getTime()) / 1000,
		).toBe(3 * 24 * 3600 + 7 * 3600 + 60);
	});
});
