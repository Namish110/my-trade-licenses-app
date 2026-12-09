import { Component, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../../core/services/api.service';

interface PaymentRow {
  paymentAuditLogId: number;
  licenceApplicationId: number;
  corporationId: number;
  txnId: string;
  amount: number;
  paymentStage: string;
  gatewayStatus: string;
  createdOn: string;
}

interface ReconcileResult {
  txnId: string;
  appId: number;
  action: string;
  gatewayStatus?: string;
  submitted?: boolean;
  submitDetails?: string;
  reason?: string;
}

@Component({
  selector: 'app-payment-reconciliation',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './payment-reconciliation.html',
  styleUrl: './payment-reconciliation.css',
})
export class PaymentReconciliation {
  payments: PaymentRow[] = [];
  isLoading = false;
  isReconciling = false;
  isReconcilingSingle = '';
  isFixing = false;
  isForceSubmitting = 0;
  reconcileResults: ReconcileResult[] = [];
  loadError = '';
  reconcileError = '';
  reconcileSuccess = '';
  searchText = '';
  statusFilter = '';

  constructor(private api: ApiService, private cdr: ChangeDetectorRef) {}

  ngOnInit(): void {
    this.loadPayments();
  }

  loadPayments(): void {
    this.isLoading = true;
    this.loadError = '';
    this.api.get<any>('payment/stuck-payments').subscribe({
      next: (res: any) => {
        this.payments = res.payments || res || [];
        this.isLoading = false;
        this.cdr.detectChanges();
      },
      error: (err: any) => {
        this.loadError = err.error?.message || 'Failed to load payments';
        this.isLoading = false;
        this.cdr.detectChanges();
      }
    });
  }

  get filteredPayments(): PaymentRow[] {
    let list = this.payments;
    if (this.statusFilter) {
      list = list.filter(p => p.paymentStage === this.statusFilter);
    }
    if (this.searchText.trim()) {
      const q = this.searchText.toLowerCase();
      list = list.filter(p =>
        p.txnId?.toLowerCase().includes(q) ||
        p.licenceApplicationId?.toString().includes(q)
      );
    }
    return list;
  }

  reconcileAll(): void {
    if (!confirm('This will check ALL stuck payments against Easebuzz and update their status. Continue?')) return;
    this.isReconciling = true;
    this.reconcileError = '';
    this.reconcileSuccess = '';
    this.reconcileResults = [];

    this.api.post<any>('payment/reconcile', {}).subscribe({
      next: (res: any) => {
        this.reconcileResults = res.results || [];
        const updated = this.reconcileResults.filter(r => r.action === 'updated').length;
        const success = this.reconcileResults.filter(r => r.gatewayStatus === 'success').length;
        this.reconcileSuccess = `Checked ${res.totalStuck} payments. ${updated} updated, ${success} confirmed as paid.`;
        this.isReconciling = false;
        this.loadPayments();
        this.cdr.detectChanges();
      },
      error: (err: any) => {
        this.reconcileError = err.error?.message || err.error?.Message || 'Reconciliation failed';
        this.isReconciling = false;
        this.cdr.detectChanges();
      }
    });
  }

  reconcileSingle(txnId: string): void {
    this.isReconcilingSingle = txnId;
    this.reconcileError = '';

    this.api.post<any>(`payment/reconcile/${txnId}`, {}).subscribe({
      next: (res: any) => {
        this.isReconcilingSingle = '';
        const status = res.gatewayStatus || res.action;
        alert(`TxnId: ${txnId}\nGateway Status: ${status}\nAction: ${res.action}`);
        this.loadPayments();
        this.cdr.detectChanges();
      },
      error: (err: any) => {
        this.isReconcilingSingle = '';
        this.reconcileError = `Failed for ${txnId}: ${err.error?.message || err.error?.Message || 'Unknown error'}`;
        this.cdr.detectChanges();
      }
    });
  }

  fixPaidNotSubmitted(): void {
    if (!confirm('This will find payments marked SUCCESS whose application was never submitted, and submit them now. Continue?')) return;
    this.isFixing = true;
    this.reconcileError = '';
    this.reconcileSuccess = '';
    this.reconcileResults = [];

    this.api.post<any>('payment/fix-submitted', {}).subscribe({
      next: (res: any) => {
        this.reconcileResults = res.results || [];
        const submitted = this.reconcileResults.filter((r: any) => r.submitted).length;
        this.reconcileSuccess = `Found ${res.totalFound} paid-but-not-submitted. ${submitted} applications now submitted.`;
        this.isFixing = false;
        this.loadPayments();
        this.cdr.detectChanges();
      },
      error: (err: any) => {
        this.reconcileError = err.error?.message || 'Fix failed';
        this.isFixing = false;
        this.cdr.detectChanges();
      }
    });
  }

  forceSubmit(appId: number): void {
    if (!confirm(`Force submit application ${appId}? This will run PAYMENT_SUCCESS + FINAL_SUBMIT.`)) return;
    this.isForceSubmitting = appId;
    this.reconcileError = '';

    this.api.post<any>(`payment/force-submit/${appId}`, {}).subscribe({
      next: (res: any) => {
        this.isForceSubmitting = 0;
        alert(`Application ${appId}:\nSubmitted: ${res.submitted}\nDetails: ${res.details}`);
        this.loadPayments();
        this.cdr.detectChanges();
      },
      error: (err: any) => {
        this.isForceSubmitting = 0;
        this.reconcileError = `Force submit failed for ${appId}: ${err.error?.message || err.error?.Message || 'Unknown error'}`;
        this.cdr.detectChanges();
      }
    });
  }

  getStatusClass(status: string): string {
    switch (status?.toUpperCase()) {
      case 'SUCCESS': return 'badge-success';
      case 'FAILURE': case 'FAILED': return 'badge-danger';
      case 'INITIATED': case 'PENDING': return 'badge-warning';
      case 'USERCANCELLED': return 'badge-secondary';
      default: return 'badge-info';
    }
  }
}
