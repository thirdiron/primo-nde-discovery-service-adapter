import { applyLabelPrefix } from './label-prefix';

describe('applyLabelPrefix', () => {
  it('joins the prefix and label with one space', () => {
    expect(applyLabelPrefix('NTK:', 'Download PDF')).toBe('NTK: Download PDF');
  });

  it('trims the prefix', () => {
    expect(applyLabelPrefix('  NTK:  ', 'Download PDF')).toBe('NTK: Download PDF');
  });

  it('returns the label unchanged when the prefix is empty, blank or missing', () => {
    expect(applyLabelPrefix('', 'Download PDF')).toBe('Download PDF');
    expect(applyLabelPrefix('   ', 'Download PDF')).toBe('Download PDF');
    expect(applyLabelPrefix(undefined, 'Download PDF')).toBe('Download PDF');
    expect(applyLabelPrefix(null, 'Download PDF')).toBe('Download PDF');
  });

  it('keeps an empty or missing label empty so the button stays hidden', () => {
    expect(applyLabelPrefix('NTK:', '')).toBe('');
    expect(applyLabelPrefix('NTK:', undefined)).toBeUndefined();
  });
});
