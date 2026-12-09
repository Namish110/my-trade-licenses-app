import { CommonModule } from '@angular/common';
import { Component, ChangeDetectorRef, OnInit } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { FormsModule } from '@angular/forms';

@Component({
  selector: 'app-system-settings',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './system-settings.html',
  styleUrl: './system-settings.css',
})
export class SystemSettings implements OnInit {
  validityYears = 1;
  validityLoading = true;
  validitySaving = false;
  validityMessage = '';
  validityError = '';
  validityAvailable = false;

  sessionTimeoutMinutes = 120;
  sessionTimeoutLoading = true;
  sessionTimeoutSaving = false;
  sessionTimeoutMessage = '';
  sessionTimeoutError = '';
  sessionTimeoutAvailable = false;

  constructor(private http: HttpClient, private cdr: ChangeDetectorRef) {}

  ngOnInit(): void {
    this.http.get<{years: number}>('/api/api/admin/licence-validity').subscribe({
      next: result => { this.validityYears = result.years; this.validityAvailable = true; this.validityLoading = false; this.cdr.markForCheck(); },
      error: error => { this.validityError = error?.error?.message || 'Unable to load licence validity.'; this.validityLoading = false; this.cdr.markForCheck(); }
    });

    this.http.get<{minutes: number}>('/api/api/admin/session-timeout').subscribe({
      next: result => { this.sessionTimeoutMinutes = result.minutes; this.sessionTimeoutAvailable = true; this.sessionTimeoutLoading = false; this.cdr.markForCheck(); },
      error: error => { this.sessionTimeoutError = error?.error?.message || 'Unable to load session timeout.'; this.sessionTimeoutLoading = false; this.cdr.markForCheck(); }
    });
  }

  saveValidity(): void {
    if (!Number.isInteger(this.validityYears) || this.validityYears < 1 || this.validityYears > 99) {
      this.validityError = 'Enter a whole number of years from 1 to 99.';
      return;
    }
    this.validitySaving = true;
    this.validityMessage = '';
    this.validityError = '';
    this.http.put('/api/api/admin/licence-validity', { years: this.validityYears }).subscribe({
      next: () => { this.validitySaving = false; this.validityMessage = 'Licence validity saved.'; this.cdr.markForCheck(); },
      error: error => { this.validitySaving = false; this.validityError = error?.error?.message || 'Unable to save licence validity.'; this.cdr.markForCheck(); }
    });
  }

  saveSessionTimeout(): void {
    if (!Number.isInteger(this.sessionTimeoutMinutes) || this.sessionTimeoutMinutes < 15 || this.sessionTimeoutMinutes > 1440) {
      this.sessionTimeoutError = 'Enter a whole number of minutes from 15 to 1440 (24 hours).';
      return;
    }
    this.sessionTimeoutSaving = true;
    this.sessionTimeoutMessage = '';
    this.sessionTimeoutError = '';
    this.http.put('/api/api/admin/session-timeout', { minutes: this.sessionTimeoutMinutes }).subscribe({
      next: () => { this.sessionTimeoutSaving = false; this.sessionTimeoutMessage = 'Session timeout saved. New logins will use this duration.'; this.cdr.markForCheck(); },
      error: error => { this.sessionTimeoutSaving = false; this.sessionTimeoutError = error?.error?.message || 'Unable to save session timeout.'; this.cdr.markForCheck(); }
    });
  }

  /** False until a server-side settings API exists. */
  readonly isConfigurable = false;
}
