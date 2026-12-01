import { CommonModule } from '@angular/common';
import { Component, ChangeDetectorRef, OnInit } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { FormsModule } from '@angular/forms';

/** Licence validity is server-backed; the other settings remain unavailable. */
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

  constructor(private http: HttpClient, private cdr: ChangeDetectorRef) {}

  ngOnInit(): void {
    this.http.get<{years: number}>('/api/api/admin/licence-validity').subscribe({
      next: result => { this.validityYears = result.years; this.validityAvailable = true; this.validityLoading = false; this.cdr.markForCheck(); },
      error: error => { this.validityError = error?.error?.message || 'Unable to load licence validity.'; this.validityLoading = false; this.cdr.markForCheck(); }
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
  /** False until a server-side settings API exists. */
  readonly isConfigurable = false;
}
