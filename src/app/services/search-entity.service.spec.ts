import { TestBed } from '@angular/core/testing';

import { SearchEntityService } from './search-entity.service';
import { SearchEntity } from '../types/searchEntity.types';
import { EntityType } from '../shared/entity-type.enum';

describe('SearchEntityService', () => {
  let service: SearchEntityService;

  const makeEntity = ({
    type,
    issn,
    eissn,
    doi,
  }: {
    type: string;
    issn?: string[];
    eissn?: string[];
    doi?: string[];
  }): SearchEntity =>
    ({
      pnx: {
        display: {
          type: [type],
        },
        addata: {
          issn,
          eissn,
          doi,
        },
      },
    }) as unknown as SearchEntity;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(SearchEntityService);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  describe('isArticle', () => {
    it('returns true when contentType is article', () => {
      const entity = makeEntity({ type: 'article' });
      expect(service.isArticle(entity)).toBe(true);
    });

    it('returns true when contentType is review', () => {
      const entity = makeEntity({ type: 'review' });
      expect(service.isArticle(entity)).toBe(true);
    });

    it('returns true when contentType is video', () => {
      const entity = makeEntity({ type: 'video' });
      expect(service.isArticle(entity)).toBe(true);
    });

    it('returns false when contentType is neither article, review, nor video', () => {
      const entity = makeEntity({ type: 'journal' });
      expect(service.isArticle(entity)).toBe(false);
    });
  });

  describe('shouldEnhanceCover', () => {
    it('returns true for an article with ISSN and no DOI', () => {
      const entity = makeEntity({ type: 'article', issn: ['1234-5678'] });
      expect(service.shouldEnhanceCover(entity)).toBe(true);
    });

    it('returns true for an article with a DOI (even if it has an ISSN)', () => {
      const entity = makeEntity({
        type: 'article',
        issn: ['1234-5678'],
        doi: ['10.1234/abc'],
      });
      expect(service.shouldEnhanceCover(entity)).toBe(true);
    });

    it('returns true for an article with a DOI and no ISSN', () => {
      const entity = makeEntity({
        type: 'article',
        doi: ['10.1234/abc'],
      });
      expect(service.shouldEnhanceCover(entity)).toBe(true);
    });

    it('returns true for an article without a DOI but with an ISSN', () => {
      const entity = makeEntity({
        type: 'article',
        issn: ['1234-5678'],
      });
      expect(service.shouldEnhanceCover(entity)).toBe(true);
    });

    it('returns false for an article with neither DOI nor ISSN', () => {
      const entity = makeEntity({ type: 'article' });
      expect(service.shouldEnhanceCover(entity)).toBe(false);
    });

    it('returns true for a journal with an ISSN', () => {
      const entity = makeEntity({ type: 'journal', issn: ['1234-5678'] });
      expect(service.shouldEnhanceCover(entity)).toBe(true);
    });

    it('returns false for a journal without an ISSN', () => {
      const entity = makeEntity({ type: 'journal' });
      expect(service.shouldEnhanceCover(entity)).toBe(false);
    });
  });

  describe('shouldEnhanceButtons', () => {
    it('returns false when the record is filtered (even if it would otherwise qualify)', () => {
      const entity = makeEntity({ type: 'journal', issn: ['1234-5678'] });
      spyOn(service, 'isFiltered').and.returnValue(true);
      expect(service.shouldEnhanceButtons(entity)).toBe(false);
    });

    it('returns true for a journal with an ISSN', () => {
      const entity = makeEntity({ type: 'journal', issn: ['1234-5678'] });
      expect(service.shouldEnhanceButtons(entity)).toBe(true);
    });

    it('returns true for an article with a DOI', () => {
      const entity = makeEntity({ type: 'article', doi: ['10.1234/abc'] });
      expect(service.shouldEnhanceButtons(entity)).toBe(true);
    });

    it('returns false for an article with only an ISSN (no DOI)', () => {
      const entity = makeEntity({ type: 'article', issn: ['1234-5678'] });
      expect(service.shouldEnhanceButtons(entity)).toBe(false);
    });

    it('returns false for a journal without an ISSN', () => {
      const entity = makeEntity({ type: 'journal' });
      expect(service.shouldEnhanceButtons(entity)).toBe(false);
    });
  });

  describe('getEntityType', () => {
    it('returns Journal for a journal with an ISSN', () => {
      const entity = makeEntity({ type: 'journal', issn: ['1234-5678'] });
      expect(service.getEntityType(entity)).toBe(EntityType.Journal);
    });

    it('returns Article for an article with a DOI', () => {
      const entity = makeEntity({ type: 'article', doi: ['10.1234/abc'] });
      expect(service.getEntityType(entity)).toBe(EntityType.Article);
    });

    it('returns Unknown for an article with an ISSN but no DOI', () => {
      const entity = makeEntity({ type: 'article', issn: ['1234-5678'] });
      expect(service.getEntityType(entity)).toBe(EntityType.Unknown);
    });

    it('returns Unknown for an article with neither DOI nor ISSN', () => {
      const entity = makeEntity({ type: 'article' });
      expect(service.getEntityType(entity)).toBe(EntityType.Unknown);
    });
  });

  describe('getIssns', () => {
    // Commas are URL-encoded, as getIssn already does for several print ISSNs.
    const decoded = (entity: SearchEntity) => decodeURIComponent(service.getIssns(entity));

    it('returns the print ISSN without its hyphen', () => {
      const entity = makeEntity({ type: 'journal', issn: ['1941-5923'] });
      expect(service.getIssns(entity)).toBe('19415923');
    });

    it('returns the print ISSN and the eISSN, print first', () => {
      const entity = makeEntity({ type: 'journal', issn: ['1941-5923'], eissn: ['1941-5924'] });
      expect(decoded(entity)).toBe('19415923,19415924');
    });

    it('returns the eISSN when the record has no print ISSN', () => {
      const entity = makeEntity({ type: 'journal', eissn: ['1941-5924'] });
      expect(service.getIssns(entity)).toBe('19415924');
    });

    it('keeps only ####-#### values when there are several, as getIssn does', () => {
      const entity = makeEntity({
        type: 'journal',
        issn: ['1941-5923', 'not an issn', '0028-4793'],
        eissn: ['1533-4406', '15334407 (online)'],
      });
      expect(decoded(entity)).toBe('19415923,00284793,15334406');
    });

    it('lists an ISSN that is both the print ISSN and the eISSN once', () => {
      const entity = makeEntity({ type: 'journal', issn: ['1941-5923'], eissn: ['1941-5923'] });
      expect(service.getIssns(entity)).toBe('19415923');
    });

    it('returns an empty string when the record has neither', () => {
      expect(service.getIssns(makeEntity({ type: 'journal' }))).toBe('');
    });
  });
});
