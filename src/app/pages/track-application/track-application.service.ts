import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { map, Observable, timeout } from 'rxjs';
import { LicenceProcessTimelineItem } from '../inspection/inspection.service';

export interface LicenceApplicationByLoginItem {
  licenceApplicationID: number;
  applicationNumber: string | null;
  tradeLicenceID: number;
  applicantName: string;
  tradeName: string;
  applicationSubmitDate: string;
  licenceApplicationStatusID?: number | null;
  licenceApplicationStatusName: string;
  currentStatusDescription: string;
  licenceNumber?: string | null;
  pincode?: string | number | null;
  doorNumber?: string | null;
  address1?: string | null;
  address2?: string | null;
  address3?: string | null;
}

export interface LicenceApplicationByLoginResponse {
  totalRecords: number;
  pageNumber: number;
  pageSize: number;
  data: LicenceApplicationByLoginItem[];
}

interface LicenceProcessTimelineResponse {
  success?: boolean;
  licenceApplicationID?: number;
  timeline?: LicenceProcessTimelineItem[];
}

@Injectable({
  providedIn: 'root'
})
export class TrackApplicationService {

  private baseUrl = '/api/api'; // proxy through Angular in dev

  constructor(private http: HttpClient) {}

  private buildUrl(url: string): string {
    const normalizedBase = this.baseUrl.replace(/\/+$/, '');
    const normalizedPath = url.replace(/^\/+/, '');
    return `${normalizedBase}/${normalizedPath}`;
  }

  get<T>(url: string) {
    return this.http.get<T>(this.buildUrl(url)).pipe(timeout(10000));
  }

  post<T>(url: string, body: any) {
    return this.http.post<T>(this.buildUrl(url), body);
  }

  put<T>(url: string, body: any) {
    return this.http.put<T>(this.buildUrl(url), body);
  }

  /**
   * The signed-in trader's submitted applications. The API takes the owner from the login token
   * (never from the request), so only the trader's own applications can be returned.
   */
  getMyApplications(
    pageNumber: number,
    pageSize: number,
    search = ''
  ): Observable<LicenceApplicationByLoginResponse> {
    const params = new HttpParams()
      .set('pageNumber', pageNumber)
      .set('pageSize', pageSize)
      .set('search', search.trim());
    return this.http
      .get<LicenceApplicationByLoginResponse>(this.buildUrl('/licence-application/mine'), { params })
      .pipe(timeout(15000));
  }

  getLicenceProcessTimeline(licenceApplicationID: number) {
    return this.http
      .get<LicenceProcessTimelineItem[] | LicenceProcessTimelineResponse>(
        this.buildUrl(`/master/licence-process/application/${licenceApplicationID}/timeline`)
      )
      .pipe(
        timeout(10000),
        map((response) => {
          if (Array.isArray(response)) {
            return response;
          }
          return response?.timeline ?? [];
        })
      );
  }

  downloadGeneratedCertificate(licenceApplicationID: number): Observable<Blob> {
    return this.http.get(
      this.buildUrl(`/licence/certificate/generated/${licenceApplicationID}/download`),
      { responseType: 'blob' }
    ).pipe(timeout(15000));
  }
}


