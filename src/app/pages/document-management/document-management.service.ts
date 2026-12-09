import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable, map } from 'rxjs';

export interface MasterDocument {
  DocumentID: number;
  DocumentName: string;
  IsMandatory: boolean;
  IsActive: boolean;
  SortOrder: number;
}

@Injectable({ providedIn: 'root' })
export class DocumentManagementService {
  private baseUrl = '/api/api/master-documents';

  constructor(private http: HttpClient) {}

  getAll(): Observable<MasterDocument[]> {
    return this.http.get<any[]>(this.baseUrl).pipe(map(rows => rows.map(d => ({
      DocumentID: d.documentID ?? d.DocumentID,
      DocumentName: d.documentName ?? d.DocumentName,
      IsMandatory: d.isMandatory ?? d.IsMandatory,
      IsActive: d.isActive ?? d.IsActive,
      SortOrder: d.sortOrder ?? d.SortOrder
    }))));
  }

  getById(id: number): Observable<MasterDocument> {
    return this.http.get<MasterDocument>(`${this.baseUrl}/${id}`);
  }

  create(doc: Partial<MasterDocument>): Observable<{ DocumentID: number }> {
    return this.http.post<{ DocumentID: number }>(this.baseUrl, doc);
  }

  update(id: number, doc: Partial<MasterDocument>): Observable<any> {
    return this.http.put(`${this.baseUrl}/${id}`, doc);
  }

  delete(id: number): Observable<any> {
    return this.http.delete(`${this.baseUrl}/${id}`);
  }
}
