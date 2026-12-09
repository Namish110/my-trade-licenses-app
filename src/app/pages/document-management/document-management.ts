import { ChangeDetectorRef, Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { DocumentManagementService, MasterDocument } from './document-management.service';
import { NotificationService } from '../../shared/components/notification/notification.service';

@Component({
  selector: 'app-document-management',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './document-management.html',
  styleUrls: ['./document-management.css']
})
export class DocumentManagement implements OnInit {
  documents: MasterDocument[] = [];
  loading = false;

  showModal = false;
  editMode = false;
  formDoc: Partial<MasterDocument> = {};

  confirmDeleteId: number | null = null;

  constructor(
    private docService: DocumentManagementService,
    private notify: NotificationService,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnInit(): void {
    this.loadDocuments();
  }

  loadDocuments() {
    this.loading = true;
    this.docService.getAll().subscribe({
      next: (res) => {
        this.documents = res;
        this.loading = false;
        this.cdr.markForCheck();
      },
      error: () => {
        this.notify.show('Failed to load documents', 'error');
        this.loading = false;
      }
    });
  }

  openAddModal() {
    this.editMode = false;
    this.formDoc = { DocumentName: '', IsMandatory: true, IsActive: true, SortOrder: this.documents.length + 1 };
    this.showModal = true;
  }

  openEditModal(doc: MasterDocument) {
    this.editMode = true;
    this.formDoc = { ...doc };
    this.showModal = true;
  }

  closeModal() {
    this.showModal = false;
    this.formDoc = {};
  }

  saveDocument() {
    if (!this.formDoc.DocumentName?.trim()) {
      this.notify.show('Document name is required', 'warning');
      return;
    }

    if (this.editMode && this.formDoc.DocumentID) {
      this.docService.update(this.formDoc.DocumentID, this.formDoc).subscribe({
        next: () => {
          this.notify.show('Document updated successfully', 'success');
          this.closeModal();
          this.loadDocuments();
        },
        error: () => this.notify.show('Failed to update document', 'error')
      });
    } else {
      this.docService.create(this.formDoc).subscribe({
        next: () => {
          this.notify.show('Document added successfully', 'success');
          this.closeModal();
          this.loadDocuments();
        },
        error: () => this.notify.show('Failed to add document', 'error')
      });
    }
  }

  toggleMandatory(doc: MasterDocument) {
    this.docService.update(doc.DocumentID, { ...doc, IsMandatory: !doc.IsMandatory }).subscribe({
      next: () => {
        doc.IsMandatory = !doc.IsMandatory;
        this.cdr.markForCheck();
        this.notify.show(`${doc.DocumentName} is now ${doc.IsMandatory ? 'mandatory' : 'optional'}`, 'success');
      },
      error: () => this.notify.show('Failed to update', 'error')
    });
  }

  toggleActive(doc: MasterDocument) {
    this.docService.update(doc.DocumentID, { ...doc, IsActive: !doc.IsActive }).subscribe({
      next: () => {
        doc.IsActive = !doc.IsActive;
        this.cdr.markForCheck();
        this.notify.show(`${doc.DocumentName} is now ${doc.IsActive ? 'active' : 'inactive'}`, 'success');
      },
      error: () => this.notify.show('Failed to update', 'error')
    });
  }

  askDelete(id: number) {
    this.confirmDeleteId = id;
  }

  cancelDelete() {
    this.confirmDeleteId = null;
  }

  confirmDelete() {
    if (!this.confirmDeleteId) return;
    this.docService.delete(this.confirmDeleteId).subscribe({
      next: () => {
        this.notify.show('Document deleted', 'success');
        this.confirmDeleteId = null;
        this.loadDocuments();
      },
      error: () => this.notify.show('Failed to delete document', 'error')
    });
  }
}
