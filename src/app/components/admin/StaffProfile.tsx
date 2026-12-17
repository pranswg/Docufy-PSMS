import React, { useState, useEffect } from "react";
import { adminMenuItems } from "../../utils/adminMenuItems";
import {
  LayoutDashboard,
  CreditCard,
  Package,
  Users,
  FileText,
  UserPlus,
  Briefcase,
  User,
  Plus,
  FileCheck,
  Calendar,
  MapPin,
  Clock,
  ArrowLeft,
  AlertCircle,
  Settings,
  Eye,
  ExternalLink,
} from "lucide-react";
import Layout from "../Layout";
import { Card } from "../ui/card";
import { Skeleton } from "../ui/skeleton";
import { useHydrating } from "../../utils/useHydrating";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { Label } from "../ui/label";
import { Textarea } from "../ui/textarea";
import { Badge } from "../ui/badge";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "../ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../ui/select";
import { toast } from "sonner";
import { jobsStore } from "../../utils/jobsStore";
import { applicationsStore, openApplicationPortfolio } from "../../utils/applicationsStore";
import { todayPHTKey } from "../../utils/pht";
import { notificationStore } from "../../utils/notificationStore";

const menuItems = adminMenuItems;

function JobPostingsSkeleton() {
  return (
    <div role="status" aria-live="polite" aria-busy="true" aria-label="Loading job postings" className="grid grid-cols-1 gap-6">
      <span className="sr-only">Loading job postings…</span>
      {Array.from({ length: 3 }).map((_, i) => (
        <Card key={i} className="p-6 bg-white shadow-sm">
          <div className="flex items-start justify-between">
            <div className="flex-1">
              <div className="mb-3 flex items-center gap-3">
                <Skeleton className="h-6 w-48 rounded-full" />
                <Skeleton className="h-5 w-16 rounded-full" />
                <Skeleton className="h-5 w-16 rounded-full" />
              </div>
              <div className="mb-4 space-y-1.5">
                <Skeleton className="h-4 w-full rounded-full" />
                <Skeleton className="h-4 w-2/3 rounded-full" />
              </div>
              <div className="flex items-center gap-6">
                <Skeleton className="h-4 w-24 rounded-full" />
                <Skeleton className="h-4 w-28 rounded-full" />
                <Skeleton className="h-4 w-20 rounded-full" />
              </div>
            </div>
            <div className="ml-6 flex items-center gap-2">
              <Skeleton className="h-8 w-32 rounded-lg" />
              <Skeleton className="h-8 w-20 rounded-lg" />
            </div>
          </div>
        </Card>
      ))}
    </div>
  );
}

function ApplicantsSkeleton() {
  return (
    <div role="status" aria-live="polite" aria-busy="true" aria-label="Loading applicants" className="space-y-4">
      <span className="sr-only">Loading applicants…</span>
      <div className="divide-y rounded-lg border bg-white">
        {Array.from({ length: 2 }).map((_, i) => (
          <div key={i} className="p-5">
            <div className="flex items-start justify-between gap-4">
              <div className="flex-1 space-y-1.5">
                <div className="flex items-baseline gap-2">
                  <Skeleton className="h-5 w-24 rounded-full" />
                  <Skeleton className="h-5 w-24 rounded-full" />
                </div>
                <Skeleton className="h-3.5 w-40 rounded-full" />
                <Skeleton className="h-3.5 w-28 rounded-full" />
                <Skeleton className="h-3 w-32 rounded-full" />
              </div>
              <Skeleton className="h-5 w-24 rounded-full" />
            </div>
            <div className="mt-4">
              <Skeleton className="h-9 w-full rounded-lg" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export default function JobBoardManagement() {
  const hydrating = useHydrating();
  const [jobs, setJobs] = useState<any[]>([]);
  const [applications, setApplications] = useState<any[]>([]);
  const [showDialog, setShowDialog] = useState(false);
  const [showCreateConfirmDialog, setShowCreateConfirmDialog] = useState(false);
  const [showStatusUpdateConfirmDialog, setShowStatusUpdateConfirmDialog] = useState(false);
  const [showArchiveConfirmDialog, setShowArchiveConfirmDialog] = useState(false);
  const [jobToArchive, setJobToArchive] = useState<any>(null);
  const [viewState, setViewState] = useState<'list' | 'applicants' | 'application'>('list');
  const [jobFilter, setJobFilter] = useState<'active' | 'archived'>('active');
  const [selectedJob, setSelectedJob] = useState<any>(null);
  const [selectedApplicant, setSelectedApplicant] =
    useState<any>(null);
  const [formData, setFormData] = useState({
    title: "",
    description: "",
    type: "Part-Time",
    duration: "",
  });
  const [statusUpdateData, setStatusUpdateData] = useState({
    status: "Pending",
    interviewDate: "",
    interviewTime: "",
    interviewLocation: "",
    rejectionReason: "",
  });

  // Load jobs and applications from centralized stores
  useEffect(() => {
    const loadData = () => {
      const jobsList = jobsStore.getJobs();
      const appsList = applicationsStore.getApplications();

      // Merge jobs with their applications
      const jobsWithApplicants = jobsList.map(job => ({
        id: job.id,
        title: job.title,
        description: job.description,
        type: job.type,
        duration: job.duration,
        status: job.status,
        applicants: appsList
          .filter(app => app.jobId === job.id)
          .map(app => ({
            id: app.id,
            name: app.name,
            firstName: app.firstName,
            lastName: app.lastName,
            email: app.email,
            phone: app.contact,
            dateApplied: app.appliedDate,
            dateTimeApplied: app.appliedDateTime,
            status: app.status,
            resumeUrl: app.portfolio || "",
            portfolioType: app.portfolioType,
            portfolioFile: app.portfolioFile,
            portfolioFileName: app.portfolioFileName,
            portfolioStoragePath: app.portfolioStoragePath || null,
            coverLetter: app.skills,
            skills: app.skills,
            interviewDate: app.interviewDate || "",
            interviewTime: app.interviewTime || "",
            interviewLocation: app.interviewLocation || "",
          }))
      }));

      setJobs(jobsWithApplicants);
      setApplications(appsList);
    };

    loadData();

    const unsubJobs = jobsStore.subscribe(loadData);
    const unsubApps = applicationsStore.subscribe(loadData);

    return () => {
      unsubJobs();
      unsubApps();
    };
  }, []);

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    setShowCreateConfirmDialog(true);
  };

  const confirmCreate = async () => {
    await jobsStore.addJob({
      title: formData.title,
      description: formData.description,
      type: formData.type as any,
      duration: formData.duration,
      status: "active",
      department: "General",
      postedDate: todayPHTKey(),
    });
    setFormData({
      title: "",
      description: "",
      type: "Part-Time",
      duration: "",
    });
    setShowCreateConfirmDialog(false);
    setShowDialog(false);
    toast.success("Job posting created successfully!");
  };


  const handleViewApplicants = (job: any) => {
    setSelectedJob(job);
    setViewState('applicants');
  };

  const handleViewResume = async (applicant: any) => {
    setSelectedApplicant(applicant);
    // Open the portfolio in a brand-new tab using the browser's native viewer —
    // real files resolve a signed URL for the private bucket first.
    const opened = await openApplicationPortfolio({
      portfolioType: applicant.portfolioType,
      portfolio: applicant.resumeUrl,
      portfolioUrl: applicant.resumeUrl,
      portfolioFile: applicant.portfolioFile,
      portfolioStoragePath: applicant.portfolioStoragePath || null,
    });
    if (!opened) {
      toast.error("No document available for this applicant");
    }
  };

  const handleViewApplication = (job: any, applicant: any) => {
    setSelectedJob(job);
    setSelectedApplicant(applicant);
    setStatusUpdateData({
      status: applicant.status,
      interviewDate: applicant.interviewDate || "",
      interviewTime: applicant.interviewTime || "",
      interviewLocation: applicant.interviewLocation || "",
      rejectionReason: applicant.rejectionReason || "",
    });
    setViewState('application');
  };

  const handleStatusUpdate = () => {
    if (statusUpdateData.status === "For Interview") {
      if (
        !statusUpdateData.interviewDate ||
        !statusUpdateData.interviewTime ||
        !statusUpdateData.interviewLocation
      ) {
        toast.error("Please fill in all interview details");
        return;
      }
    }

    if (statusUpdateData.status === "Rejected") {
      if (!statusUpdateData.rejectionReason.trim()) {
        toast.error("Please provide a reason for rejection");
        return;
      }
    }

    setShowStatusUpdateConfirmDialog(true);
  };

  const confirmStatusUpdate = () => {
    // Update in applicationsStore for system-wide sync
    if (selectedApplicant?.id) {
      const updates: any = {
        status: statusUpdateData.status,
      };

      if (statusUpdateData.status === 'For Interview') {
        updates.interviewDate = statusUpdateData.interviewDate;
        updates.interviewTime = statusUpdateData.interviewTime;
        updates.interviewLocation = statusUpdateData.interviewLocation;
      }

      if (statusUpdateData.status === 'Rejected') {
        updates.rejectionReason = statusUpdateData.rejectionReason;
      }

      applicationsStore.updateApplication(selectedApplicant.id, updates);

      // Create notification for applicant
      let notificationMessage = '';
      if (statusUpdateData.status === 'Under Review') {
        notificationMessage = `Your application for "${selectedJob?.title}" is now under review.`;
      } else if (statusUpdateData.status === 'For Interview') {
        notificationMessage = `You've been invited for an interview for "${selectedJob?.title}" on ${statusUpdateData.interviewDate} at ${statusUpdateData.interviewTime}.`;
      } else if (statusUpdateData.status === 'Approved') {
        notificationMessage = `Congratulations! Your application for "${selectedJob?.title}" has been approved.`;
      } else if (statusUpdateData.status === 'Rejected') {
        notificationMessage = `Your application for "${selectedJob?.title}" has been rejected.`;
      }

      if (notificationMessage) {
        notificationStore.addNotification(
          'status_update',
          'Application Update',
          notificationMessage,
          {
            clickable: true,
            relatedRoute: `/customer/job-board?appId=${selectedApplicant.id}`,
            recipientRole: 'customer',
            recipientEmail: selectedApplicant.email,
          }
        );
      }
    }

    toast.success(
      `Application status updated to ${statusUpdateData.status}`,
    );
    setShowStatusUpdateConfirmDialog(false);
    setViewState('applicants');
  };

  const handleArchiveJob = (job: any) => {
    setJobToArchive(job);
    setShowArchiveConfirmDialog(true);
  };

  const confirmArchiveJob = () => {
    if (jobToArchive) {
      jobsStore.archiveJob(jobToArchive.id);
      toast.success(`Job "${jobToArchive.title}" has been archived`);
      setShowArchiveConfirmDialog(false);
      setJobToArchive(null);
    }
  };

  const handleUnarchiveJob = (job: any) => {
    jobsStore.unarchiveJob(job.id);
    toast.success(`Job "${job.title}" has been restored to active`);
  };

  const handleStatusChange = (
    jobId: string,
    applicantId: number,
    newStatus: string,
  ) => {
    setJobs((prevJobs) =>
      prevJobs.map((job) =>
        job.id === jobId
          ? {
              ...job,
              applicants: job.applicants.map((applicant: any) =>
                applicant.id === applicantId
                  ? { ...applicant, status: newStatus }
                  : applicant,
              ),
            }
          : job,
      ),
    );
    // Update the selected job in the dialog
    if (selectedJob?.id === jobId) {
      setSelectedJob((prev: any) => ({
        ...prev,
        applicants: prev.applicants.map((applicant: any) =>
          applicant.id === applicantId
            ? { ...applicant, status: newStatus }
            : applicant,
        ),
      }));
    }
  };

  const getStatusBadgeClass = (status: string) => {
    switch (status) {
      case "Pending":
        return "bg-blue-100 text-yellow-700";
      case "Under Review":
        return "bg-blue-100 text-blue-700";
      case "For Interview":
        return "bg-blue-100 text-blue-700";
      case "Approved":
        return "bg-blue-100 text-blue-700";
      case "Rejected":
        return "bg-red-100 text-red-700";
      default:
        return "bg-gray-100 text-gray-700";
    }
  };

  return (
    <Layout menuItems={menuItems} title="Job Board Management" showBackButton>
      {viewState === 'list' && (
        <div className="space-y-8">
          {/* Header */}
          <div className="flex items-center justify-between">
            <div>
              <p className="text-gray-500 mt-1">
                Manage job postings and applications
              </p>
            </div>
            <Button
              variant="primary"
              onClick={() => setShowDialog(true)}
            >
              <Plus className="w-4 h-4" />
              New Job Posting
            </Button>
          </div>

          {/* Filter Tabs */}
          <div className="flex items-center gap-2 border-b border-gray-200">
            <button
              onClick={() => setJobFilter('active')}
              className={`px-4 py-2 font-semibold text-sm border-b-2 transition-colors ${
                jobFilter === 'active'
                  ? 'border-[#2F6FD6] text-[#2F6FD6]'
                  : 'border-transparent text-gray-500 hover:text-gray-700'
              }`}
            >
              Active Jobs ({jobs.filter(j => j.status === 'active').length})
            </button>
            <button
              onClick={() => setJobFilter('archived')}
              className={`px-4 py-2 font-semibold text-sm border-b-2 transition-colors ${
                jobFilter === 'archived'
                  ? 'border-[#2F6FD6] text-[#2F6FD6]'
                  : 'border-transparent text-gray-500 hover:text-gray-700'
              }`}
            >
              Archived Jobs ({jobs.filter(j => j.status === 'archived').length})
            </button>
          </div>

          {/* Job Listings */}
          {hydrating && <JobPostingsSkeleton />}
          <div className={hydrating ? "hidden" : "grid grid-cols-1 gap-6"}>
            {jobs.filter(job => job.status === jobFilter).map((job) => (
              <Card
                key={job.id}
                className="p-6 bg-white shadow-sm"
              >
                <div className="flex items-start justify-between">
                  <div className="flex-1">
                    <div className="flex items-center gap-3 mb-3">
                      <h3 className="text-xl font-semibold text-gray-900">
                        {job.title}
                      </h3>
                      <Badge className="bg-blue-100 text-blue-700">
                        {job.type}
                      </Badge>
                      <Badge className={job.status === 'archived' ? 'bg-gray-100 text-gray-700' : 'bg-blue-100 text-blue-700'}>
                        {job.status}
                      </Badge>
                    </div>

                    <p className="text-gray-600 mb-4">
                      {job.description}
                    </p>

                    <div className="flex items-center gap-6 text-sm text-gray-600">
                      <div>
                        <strong>Duration:</strong> {job.duration}
                      </div>
                      <div>
                        <strong>Applications:</strong>{" "}
                        {job.applicants.length}
                      </div>
                      <div>
                        <strong>Posted:</strong> {job.id}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 ml-6">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => handleViewApplicants(job)}
                    >
                      View Applicants
                    </Button>
                    {job.status === 'active' ? (
                      <Button
                        variant="destructive-outline"
                        size="sm"
                        onClick={() => handleArchiveJob(job)}
                      >
                        Archive
                      </Button>
                    ) : (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => handleUnarchiveJob(job)}
                      >
                        Restore
                      </Button>
                    )}
                  </div>
                </div>
              </Card>
            ))}
            {jobs.filter(job => job.status === jobFilter).length === 0 && (
              <div className="text-center py-12 text-gray-500">
                <p className="text-lg font-medium">No {jobFilter} jobs found</p>
                <p className="text-sm mt-2">
                  {jobFilter === 'active'
                    ? 'Create a new job posting to get started.'
                    : 'Archived jobs will appear here for future reference.'}
                </p>
              </div>
            )}
          </div>
        </div>
      )}

      {viewState === 'applicants' && (
        <div className="space-y-6">
          <div className="flex items-center gap-4">
            <Button
              variant="ghost"
              onClick={() => setViewState('list')}
            >
              <ArrowLeft className="w-4 h-4" />
              Back to Job Postings
            </Button>
            <div>
              <h2 className="text-2xl font-semibold text-[#10316B]">
                Applicants for {selectedJob?.title}
              </h2>
              <p className="text-gray-600 mt-1">
                Review and manage student applications for this position.
              </p>
            </div>
          </div>

          {hydrating && <ApplicantsSkeleton />}
          <div className={hydrating ? "hidden" : "space-y-4"}>
            {selectedJob?.applicants && selectedJob.applicants.length > 0 ? (
              <div className="border rounded-lg bg-white divide-y">
                {selectedJob.applicants.map((applicant: any) => (
                  <div
                    key={applicant.id}
                    className="p-5 hover:bg-gray-50"
                  >
                    <div className="flex items-start justify-between gap-4">
                      <div className="flex-1">
                        <div className="flex items-baseline gap-2">
                          <p className="font-semibold text-gray-900 text-lg">
                            {applicant.firstName}
                          </p>
                          <p className="font-semibold text-gray-900 text-lg">
                            {applicant.lastName}
                          </p>
                        </div>
                        <p className="text-sm text-gray-500 mt-1">
                          {applicant.email}
                        </p>
                        <p className="text-sm text-gray-500">
                          {applicant.phone}
                        </p>
                        <p className="text-xs text-gray-500 mt-1">
                          Applied: {applicant.dateTimeApplied || applicant.dateApplied}
                        </p>
                      </div>

                      <div className="space-y-2">
                        <Badge
                          className={getStatusBadgeClass(
                            applicant.status,
                          )}
                        >
                          {applicant.status}
                        </Badge>
                        {applicant.status === "For Interview" && applicant.interviewDate && (
                          <div className="text-xs text-gray-600 mt-2">
                            <p className="flex items-center gap-1">
                              <Calendar className="w-3 h-3" />
                              {applicant.interviewDate}
                            </p>
                            <p className="flex items-center gap-1">
                              <Clock className="w-3 h-3" />
                              {applicant.interviewTime}
                            </p>
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="mt-4">
                      <Button
                        variant="outline"
                        size="sm"
                        className="w-full"
                        onClick={() =>
                          handleViewApplication(
                            selectedJob,
                            applicant,
                          )
                        }
                      >
                        <FileText className="w-4 h-4 mr-2" />
                        View Application
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="py-8 text-center text-gray-500 bg-white border rounded-lg">
                No applications received yet.
              </div>
            )}
          </div>
        </div>
      )}

      {viewState === 'application' && (
        <div className="space-y-6">
          <div className="flex items-center gap-4">
            <Button
              variant="ghost"
              onClick={() => setViewState('applicants')}
            >
              <ArrowLeft className="w-4 h-4" />
              Back to Applicants
            </Button>
            <div>
              <h2 className="text-2xl font-semibold text-[#10316B]">
                Application Details
              </h2>
              <p className="text-gray-600 mt-1">
                Review application and update status
              </p>
            </div>
          </div>

          <div className="space-y-6">
            {/* Applicant Information */}
            <Card className="p-5 bg-white">
              <h3 className="font-semibold text-gray-900 mb-4">
                Applicant Information
              </h3>
              <div className="grid grid-cols-2 gap-4 text-sm">
                <div>
                  <p className="text-gray-600">First Name</p>
                  <p className="font-medium text-gray-900">
                    {selectedApplicant?.firstName}
                  </p>
                </div>
                <div>
                  <p className="text-gray-600">Last Name</p>
                  <p className="font-medium text-gray-900">
                    {selectedApplicant?.lastName}
                  </p>
                </div>
                <div>
                  <p className="text-gray-600">Email</p>
                  <p className="font-medium text-gray-900">
                    {selectedApplicant?.email}
                  </p>
                </div>
                <div>
                  <p className="text-gray-600">Phone Number</p>
                  <p className="font-medium text-gray-900">
                    {selectedApplicant?.phone}
                  </p>
                </div>
                <div className="col-span-2">
                  <p className="text-gray-600">Date & Time Applied</p>
                  <p className="font-medium text-gray-900">
                    {selectedApplicant?.dateTimeApplied || selectedApplicant?.dateApplied}
                  </p>
                </div>
              </div>
            </Card>

            {/* Skills / Message */}
            <Card className="p-5 bg-white">
              <h3 className="font-semibold text-gray-900 mb-3">
                Skills / Message
              </h3>
              <p className="text-sm text-gray-700 leading-relaxed">
                {selectedApplicant?.skills || selectedApplicant?.coverLetter}
              </p>
            </Card>

            {/* Portfolio / Resume */}
            {(selectedApplicant?.resumeUrl || selectedApplicant?.portfolioFileName) && (
              <Card className="p-5 bg-white">
                <h3 className="font-semibold text-gray-900 mb-3">
                  Portfolio / Resume
                </h3>
                {selectedApplicant?.portfolioType === 'file' ? (
                  <div className="space-y-3">
                    <div className="flex items-center gap-3 p-3 bg-gray-50 rounded-lg">
                      <FileCheck className="w-5 h-5 text-blue-600" />
                      <div className="flex-1">
                        <p className="text-sm font-medium text-gray-900">
                          {selectedApplicant?.portfolioFileName || 'Uploaded File'}
                        </p>
                        <p className="text-xs text-gray-500">PDF/Image Upload</p>
                      </div>
                    </div>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => handleViewResume(selectedApplicant)}
                      className="w-full"
                    >
                      <Eye className="w-4 h-4 mr-2" />
                      View Portfolio
                    </Button>
                  </div>
                ) : (
                  <div className="space-y-3">
                    <div className="flex items-center gap-3 p-3 bg-gray-50 rounded-lg">
                      <FileCheck className="w-5 h-5 text-blue-600" />
                      <div className="flex-1">
                        <p className="text-sm font-medium text-gray-900 break-all">
                          {selectedApplicant?.resumeUrl}
                        </p>
                        <p className="text-xs text-gray-500">External Link</p>
                      </div>
                    </div>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => window.open(selectedApplicant?.resumeUrl, '_blank')}
                      className="w-full"
                    >
                      <ExternalLink className="w-4 h-4 mr-2" />
                      Open Link in New Tab
                    </Button>
                  </div>
                )}
              </Card>
            )}

            {/* Status Update */}
            <Card className="p-5 bg-white border-2 border-blue-200 border-2 border-blue-200">
              <h3 className="font-semibold text-gray-900 mb-4">
                Update Application Status
              </h3>
              <div className="space-y-4">
                <div className="space-y-2">
                  <Label>Application Status</Label>
                  <Select
                    value={statusUpdateData.status}
                    onValueChange={(value) =>
                      setStatusUpdateData((prev) => ({
                        ...prev,
                        status: value,
                      }))
                    }
                  >
                    <SelectTrigger className="bg-white">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="Pending">Pending</SelectItem>
                      <SelectItem value="Under Review">Under Review</SelectItem>
                      <SelectItem value="For Interview">For Interview</SelectItem>
                      <SelectItem value="Approved">Approved</SelectItem>
                      <SelectItem value="Rejected">Rejected</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                {statusUpdateData.status === "For Interview" && (
                  <>
                    <div className="space-y-2">
                      <Label>Interview Date *</Label>
                      <Input
                        type="date"
                        className="bg-white"
                        value={statusUpdateData.interviewDate}
                        onChange={(e) =>
                          setStatusUpdateData((prev) => ({
                            ...prev,
                            interviewDate: e.target.value,
                          }))
                        }
                      />
                    </div>
                    <div className="space-y-2">
                      <Label>Interview Time *</Label>
                      <Input
                        type="time"
                        className="bg-white"
                        value={statusUpdateData.interviewTime}
                        onChange={(e) =>
                          setStatusUpdateData((prev) => ({
                            ...prev,
                            interviewTime: e.target.value,
                          }))
                        }
                      />
                    </div>
                    <div className="space-y-2">
                      <Label>Interview Location *</Label>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="text-xs mb-2 w-full"
                        onClick={() =>
                          setStatusUpdateData((prev) => ({
                            ...prev,
                            interviewLocation: "Docufy Print Shop, Main Office, 2nd Floor",
                          }))
                        }
                      >
                        Use Docufy Address
                      </Button>
                      <Input
                        placeholder="e.g., Main Office, 2nd Floor or enter custom address"
                        className="bg-white"
                        value={statusUpdateData.interviewLocation}
                        onChange={(e) =>
                          setStatusUpdateData((prev) => ({
                            ...prev,
                            interviewLocation: e.target.value,
                          }))
                        }
                      />
                    </div>
                  </>
                )}

                {statusUpdateData.status === "Rejected" && (
                  <div className="space-y-2">
                    <Label>Reason for Rejection *</Label>
                    <Textarea
                      placeholder="Explain why this application was rejected..."
                      className="bg-white"
                      rows={4}
                      value={statusUpdateData.rejectionReason}
                      onChange={(e) =>
                        setStatusUpdateData((prev) => ({
                          ...prev,
                          rejectionReason: e.target.value,
                        }))
                      }
                    />
                    <p className="text-xs text-gray-500">
                      This reason will be shown to the applicant
                    </p>
                  </div>
                )}
              </div>
              <div className="flex justify-end gap-3 mt-6">
                <Button
                  variant="outline"
                  onClick={() => setViewState('applicants')}
                >
                  Cancel
                </Button>
                <Button
                  variant="primary"
                  onClick={handleStatusUpdate}
                >
                  Update Status
                </Button>
              </div>
            </Card>
          </div>
        </div>
      )}

      {/* Create Job Dialog */}
      <Dialog open={showDialog} onOpenChange={setShowDialog}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Create New Job Posting</DialogTitle>
            <DialogDescription>
              Fill in the details to create a new job
              opportunity
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreate} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="title">Job Title *</Label>
              <Input
                id="title"
                type="text"
                value={formData.title}
                onChange={(e) =>
                  setFormData((prev) => ({
                    ...prev,
                    title: e.target.value,
                  }))
                }
                placeholder="e.g., Part-Time Print Shop Assistant"
                required
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="description">Description *</Label>
              <Textarea
                id="description"
                value={formData.description}
                onChange={(e) =>
                  setFormData((prev) => ({
                    ...prev,
                    description: e.target.value,
                  }))
                }
                placeholder="Describe the role, responsibilities, and requirements..."
                rows={4}
                required
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="type">Job Type *</Label>
                <Select
                  value={formData.type}
                  onValueChange={(value) =>
                    setFormData((prev) => ({
                      ...prev,
                      type: value,
                    }))
                  }
                >
                  <SelectTrigger className="h-10 bg-white">
                    <SelectValue placeholder="Select job type" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Part-Time">Part-Time</SelectItem>
                    <SelectItem value="Full-Time">Full-Time</SelectItem>
                    <SelectItem value="Contract">Contract</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label htmlFor="duration">Duration *</Label>
                <Input
                  id="duration"
                  type="text"
                  value={formData.duration}
                  onChange={(e) =>
                    setFormData((prev) => ({
                      ...prev,
                      duration: e.target.value,
                    }))
                  }
                  placeholder="e.g., 15-20 hours/week"
                  required
                />
              </div>
            </div>

            <div className="flex gap-3 pt-4">
              <Button
                type="button"
                variant="outline"
                className="flex-1"
                onClick={() => setShowDialog(false)}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                variant="primary"
                className="flex-1"
              >
                Create Job Posting
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Create Job Confirmation Dialog */}
      <Dialog open={showCreateConfirmDialog} onOpenChange={setShowCreateConfirmDialog}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <div className="flex items-center gap-3 mb-2">
              <div className="w-12 h-12 bg-blue-100 rounded-full flex items-center justify-center">
                <AlertCircle className="w-6 h-6 text-[#1668D9]" />
              </div>
              <div>
                <DialogTitle className="text-xl">Docufy</DialogTitle>
                <p className="text-sm text-gray-600 font-normal">Create Job Posting?</p>
              </div>
            </div>
            <DialogDescription className="text-base">
              Visible to all visitors immediately.
            </DialogDescription>
          </DialogHeader>
          <div className="flex gap-2 justify-end">
            <Button
              variant="outline"
              onClick={() => setShowCreateConfirmDialog(false)}
            >
              Cancel
            </Button>
            <Button
              variant="primary"
              onClick={confirmCreate}
            >
              Create Posting
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Status Update Confirmation Dialog */}
      <Dialog open={showStatusUpdateConfirmDialog} onOpenChange={setShowStatusUpdateConfirmDialog}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <div className="flex items-center gap-3 mb-2">
              <div className="w-12 h-12 bg-blue-100 rounded-full flex items-center justify-center">
                <AlertCircle className="w-6 h-6 text-[#1668D9]" />
              </div>
              <div>
                <DialogTitle className="text-xl">Docufy</DialogTitle>
                <p className="text-sm text-gray-600 font-normal">Update Application Status?</p>
              </div>
            </div>
            <DialogDescription className="text-base">
              Set this application to <span className="font-semibold">{statusUpdateData.status}</span>.
            </DialogDescription>
          </DialogHeader>
          <div className="flex gap-2 justify-end">
            <Button
              variant="outline"
              onClick={() => setShowStatusUpdateConfirmDialog(false)}
            >
              Cancel
            </Button>
            <Button
              variant="primary"
              onClick={confirmStatusUpdate}
            >
              Update Status
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Archive Job Confirmation Dialog */}
      <Dialog open={showArchiveConfirmDialog} onOpenChange={setShowArchiveConfirmDialog}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <div className="flex items-center gap-3 mb-2">
              <div className="w-12 h-12 bg-amber-100 rounded-full flex items-center justify-center">
                <AlertCircle className="w-6 h-6 text-amber-600" />
              </div>
              <div>
                <DialogTitle className="text-xl">Archive Job Posting?</DialogTitle>
              </div>
            </div>
            <DialogDescription className="text-base">
              <span className="font-semibold">{jobToArchive?.title}</span> leaves the job board. It can be restored later.
            </DialogDescription>
          </DialogHeader>
          <div className="flex gap-2 justify-end">
            <Button
              variant="outline"
              onClick={() => {
                setShowArchiveConfirmDialog(false);
                setJobToArchive(null);
              }}
            >
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={confirmArchiveJob}
            >
              Archive Job
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </Layout>
  );
}

