import { Injectable } from '@angular/core';
import { SearchEntity } from '../types/searchEntity.types';
import { EntityType } from '../shared/entity-type.enum';

@Injectable({
  providedIn: 'root',
})
export class SearchEntityService {
  // Primo content types we treat as articles: each is looked up by DOI
  // through the article endpoint.
  private readonly articleContentTypes = ['article', 'review', 'video'];

  constructor() {}

  isFiltered = (result: SearchEntity): boolean => {
    let validation = false;

    // On new result object is it:
    // result.pnx.delivery.delcategory[0] !== "Remote Search Resource"

    // if (result && result.delivery) {
    //   if (result.delivery.deliveryCategory && result.delivery.deliveryCategory.length > 0) {
    //     const deliveryCategory = result.delivery.deliveryCategory[0].trim().toLowerCase();

    //     if (deliveryCategory === "alma-p" && !showPrintRecords()) {
    //       validation = true;
    //     }
    //   }
    // }

    return validation;
  };

  shouldEnhanceCover = (result: SearchEntity): boolean => {
    let shouldEnhanceCover = false;

    const isJournal = this.isJournal(result);
    const isArticle = this.isArticle(result);
    const hasIssn = !!this.getIssn(result);
    const hasDoi = !!this.getDoi(result);

    if (isArticle && hasDoi) {
      shouldEnhanceCover = true;
    }

    if (isArticle && !hasDoi && hasIssn) {
      shouldEnhanceCover = true;
    }

    if (isJournal && hasIssn) {
      shouldEnhanceCover = true;
    }

    return shouldEnhanceCover;
  };

  shouldEnhanceButtons = (result: SearchEntity): boolean => {
    let shouldEnhanceButtons = false;

    if (!this.isFiltered(result)) {
      const isJournal = this.isJournal(result);
      const isArticle = this.isArticle(result);
      const hasIssn = !!this.getIssn(result);
      const hasDoi = !!this.getDoi(result);

      // Buttons: show for journals with ISSN or articles with a DOI
      // not for articles with only ISSN
      if (isJournal && hasIssn) {
        shouldEnhanceButtons = true;
      }

      if (isArticle && hasDoi) {
        shouldEnhanceButtons = true;
      }
    }

    return shouldEnhanceButtons;
  };

  isArticle = (result: SearchEntity): boolean => {
    let validation = false;

    if (result && result.pnx) {
      if (result.pnx.display && result.pnx.display.type) {
        const contentType = result.pnx.display.type[0]?.trim().toLowerCase();

        if (
          this.articleContentTypes.some(
            articleContentType => contentType?.indexOf(articleContentType) > -1
          )
        ) {
          validation = true;
        }
      }
    }

    return validation;
  };

  isJournal = (result: SearchEntity): boolean => {
    let validation = false;

    if (result && result.pnx) {
      if (result.pnx.display && result.pnx.display.type) {
        const contentType = result.pnx.display.type[0]?.trim().toLowerCase();

        if (contentType?.indexOf('journal') > -1) {
          validation = true;
        }
      }
    }

    return validation;
  };

  /**
   * Used only to check whether the record has an ISSN (shouldEnhanceCover, shouldEnhanceButtons,
   * getEntityType). It returns the print ISSNs, falling back to the eISSNs only when there are none.
   * API lookups use getIssns instead, which sends both, so a journal flagged under its eISSN is found.
   */
  getIssn = (result: SearchEntity): string => {
    let issn = '';

    if (result && result.pnx && result.pnx.addata) {
      if (result.pnx.addata.issn) {
        if (result.pnx.addata.issn.length > 1) {
          issn = result.pnx.addata.issn
            .filter(function (issn) {
              return issn.length < 10 && /[\S]{4}\-[\S]{4}/.test(issn);
            })
            .join(',')
            .trim()
            .replace(/-/g, '');
        } else {
          if (result.pnx.addata.issn[0]) {
            issn = result.pnx.addata.issn[0].trim().replace('-', '');
          }
        }
      }

      if (result.pnx.addata.eissn && !issn) {
        if (result.pnx.addata.eissn.length > 1) {
          issn = result.pnx.addata.eissn
            .filter(function (issn) {
              return issn.length < 10 && /[\S]{4}\-[\S]{4}/.test(issn);
            })
            .join(',')
            .trim()
            .replace(/-/g, '');
        } else {
          if (result.pnx.addata.eissn[0]) {
            issn = result.pnx.addata.eissn[0].trim().replace('-', '');
          }
        }
      }
    }

    const encoded = encodeURIComponent(issn);
    return encoded;
  };

  /**
   * Every print ISSN and eISSN on the record, hyphens removed, joined with commas for the journal
   * search (`/search?issns=`), which matches each value against both print and electronic
   * identifiers. Unlike getIssn, this includes the eISSNs when the record also has a print ISSN, so a
   * journal flagged only under its eISSN is still found.
   */
  getIssns = (result: SearchEntity): string => {
    const addata = result?.pnx?.addata;
    const issns = [...this.issnValues(addata?.issn), ...this.issnValues(addata?.eissn)];
    return encodeURIComponent([...new Set(issns)].join(','));
  };

  // Same rules as getIssn: when there are several values, only those in ####-#### form are kept.
  private issnValues(values: string[] | undefined): string[] {
    if (!values?.length) {
      return [];
    }
    const kept =
      values.length > 1
        ? values.filter(issn => issn.length < 10 && /[\S]{4}\-[\S]{4}/.test(issn))
        : [values[0]];
    return kept.map(issn => issn?.trim().replace(/-/g, '')).filter(issn => !!issn);
  }

  getDoi = (result: SearchEntity): string => {
    let doi = '';
    if (result && result.pnx) {
      if (result.pnx.addata && result.pnx.addata.doi) {
        if (result.pnx.addata.doi[0]) {
          doi = result.pnx.addata.doi[0].trim();
        }
      }
    }

    const encoded = encodeURIComponent(doi);
    return encoded;
  };

  // Type is used to determine which API endpoint is used, either doi article lookup or issn journal lookup
  getEntityType = (entity: SearchEntity): EntityType | undefined => {
    let type = EntityType.Unknown;

    if (this.isJournal(entity) && this.getIssn(entity)) {
      return EntityType.Journal;
    }

    if (this.isArticle(entity) && this.getDoi(entity)) {
      return EntityType.Article;
    }

    return type;
  };
}
