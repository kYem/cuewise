import { expect, vi } from 'vitest';

/** Records each file a click downloads: the names, and the text of the only Blob made. */
export function captureDownload() {
  const createObjectURL = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:mock-url');
  vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
  const names: string[] = [];
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
    this: HTMLAnchorElement
  ) {
    names.push(this.download);
  });
  return {
    names,
    text: () => {
      expect(createObjectURL).toHaveBeenCalledTimes(1);
      const [blob] = createObjectURL.mock.calls[0] ?? [];
      expect(blob).toBeInstanceOf(Blob);
      return (blob as Blob).text();
    },
  };
}
