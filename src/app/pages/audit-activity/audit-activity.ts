import { CommonModule } from '@angular/common';
import { HttpClient, HttpParams } from '@angular/common/http';
import { ChangeDetectorRef, Component } from '@angular/core';
import { FormsModule } from '@angular/forms';

interface AuditRow { auditId: number; occurredUtc: string; actorLoginId: number | null; actorRole: string | null; httpMethod: string; routePattern: string; recordId: number | null; statusCode: number; correlationId: string; durationMs: number; }
@Component({ selector: 'app-audit-activity', standalone: true, imports: [CommonModule, FormsModule], templateUrl: './audit-activity.html' })
export class AuditActivity {
  rows: AuditRow[] = []; total = 0; page = 1; pageSize = 50; fromDate = ''; toDate = ''; actorId = ''; loading = false; error = '';
  constructor(private http: HttpClient, private cdr: ChangeDetectorRef) {}
  ngOnInit(): void { this.load(); }
  load(): void {
    if (this.fromDate && this.toDate && this.fromDate > this.toDate) { this.error = 'From date must be on or before to date.'; return; }
    this.error = ''; this.loading = true;
    let params = new HttpParams().set('page', this.page).set('pageSize', this.pageSize);
    if (this.fromDate) params = params.set('fromDate', this.fromDate);
    if (this.toDate) params = params.set('toDate', this.toDate);
    if (this.actorId.trim()) params = params.set('actorId', this.actorId.trim());
    this.http.get<{total: number; rows: AuditRow[]}>('/api/api/audit-activity', { params }).subscribe({
      next: data => { this.rows = data.rows ?? []; this.total = data.total; this.loading = false; this.cdr.markForCheck(); },
      error: () => { this.rows = []; this.total = 0; this.loading = false; this.error = 'Unable to load audit activity. Check that the audit database migration is installed.'; this.cdr.markForCheck(); }
    });
  }
  apply(): void { this.page = 1; this.load(); }
  exportPage(): void {
    const escape = (v: unknown) => '"' + String(v ?? '').replace(/^[=+\-@\t\r]/, "'$&").replace(/"/g, '""') + '"';
    const cols: (keyof AuditRow)[] = ['auditId','occurredUtc','actorLoginId','actorRole','httpMethod','routePattern','recordId','statusCode','correlationId','durationMs'];
    const csv = [cols.join(','), ...this.rows.map(row => cols.map(c => escape(row[c])).join(','))].join('\r\n');
    const url = URL.createObjectURL(new Blob(['\ufeff', csv], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a'); a.href = url; a.download = 'audit-activity-page.csv'; a.click(); URL.revokeObjectURL(url);
  }
}
