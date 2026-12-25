// @vitest-environment node
import { describe, expect, it } from "vitest";
import { cellValue, columnName, formats, makeOfficeFile, sampleRows, sampleSlides, sampleWord } from "../lib/document-studio";

describe("document studio", () => {
  it("calculates sample values and detects invalid formulas", () => {
    expect(columnName(26)).toBe("AA");
    expect(cellValue(sampleRows, 1, 3)).toBe("150");
    expect(cellValue(sampleRows, 3, 3)).toBe("300");
    expect(cellValue([["=A1"]], 0, 0)).toBe("#ERROR");
    expect(cellValue([["=2+3*4"]], 0, 0)).toBe("14");
  });
  it.each(["word", "excel", "powerpoint"] as const)("exports a %s Office package", async kind => {
    const file = await makeOfficeFile({ kind, name: "Sample", word: sampleWord, rows: sampleRows, slides: sampleSlides });
    expect(file.name).toBe("Sample." + formats[kind].extension);
    expect(file.type).toBe(formats[kind].mime);
    expect(new Uint8Array(await file.arrayBuffer()).slice(0, 2)).toEqual(new Uint8Array([0x50, 0x4b]));
  });
});
