# HydroAutoCA Technical Design

## Goal

HydroAutoCA should evolve from a browser-side exhibit prototype into a professional hydrogeology production system with:

- durable project storage
- real user and organization hierarchy
- shared project access
- source-document and import tracking
- server-side exhibit generation for PDF and DXF
- a deployment model that works behind the current Cloudflare tunnel and can later be handed off cleanly

## Current Gaps

- Auth is header-based development impersonation, not a real login system.
- Project access is effectively single-owner.
- Map rendering and DXF generation are browser-side and pixel-based.
- There is no durable source-document catalog or import job history.
- Viewport and title block behavior are display artifacts, not authoritative sheet definitions.

## Target Architecture

### Application Layout

- `client/`
  - React workspace for project management, map authoring, hydrographs, imports, export jobs
- `server/`
  - Express API for auth, organizations, projects, wells, samples, imports, exhibit job orchestration
- `postgres`
  - canonical relational store for users, orgs, projects, wells, samples, import jobs, source documents
- `object storage`
  - raw uploads, generated exports, cached basemaps
- `python exhibit engine`
  - GIS-native export worker for authoritative PDF and DXF output

### Deployment

Short term:

- frontend behind `hydro.roonytoony.dev`
- backend exposed through frontend `/api`
- PostgreSQL persisted locally as if production
- source documents stored on disk with stable storage keys

Long term:

- move app to your buddy’s host or a shared VM
- keep Cloudflare hostname pointed at the new origin
- migrate PostgreSQL and storage volume
- reissue secrets and user passwords

## Identity And Access

### Core Model

- `User`
  - global identity
- `Organization`
  - tenant boundary
- `OrganizationMembership`
  - role per organization
- `Project`
  - belongs to one organization
- `ProjectMembership`
  - role per project

### Roles

Organization roles:

- `OWNER`
  - billing, org settings, all projects
- `ADMIN`
  - all projects, invites, imports, exports
- `EDITOR`
  - create/edit projects and data
- `VIEWER`
  - read-only

Project roles:

- `OWNER`
- `EDITOR`
- `VIEWER`

### Auth Strategy

Phase 1:

- keep development header bypass only behind `DEV_AUTH_BYPASS`
- add `/api/session`
- scope all reads and writes by organization, not individual owner

Phase 2:

- local email/password auth using DB-backed users
- session cookie or signed token
- invite flow for your buddy and future users

Phase 3:

- optional external identity provider if needed

## Data Model

### Core Tables

- `Organization`
- `User`
- `OrganizationMembership`
- `Project`
- `ProjectMembership`
- `Well`
- `SampleEvent`

### Ingest And Document Tables

- `SourceDocument`
  - original uploaded file metadata
  - storage key
  - source path
  - checksum
  - extracted metadata
- `ImportJob`
  - tracks parsing and import history
  - pending/running/complete/failed
  - summary JSON
  - error details

### Project Metadata Needed For Exhibits

- `slug`
- `status`
- `clientName`
- `siteName`
- `coordinateSystem`
- `targetSrid`
- `defaultSheetSize`
- `viewportConfig`
- dynamic sheet titles and drafter/checker fields

## Source Document And Import Pipeline

### Target Flow

1. User creates a project shell.
2. User uploads files or links a SafeShare path.
3. A `SourceDocument` row is created.
4. An `ImportJob` is queued.
5. The importer extracts:
   - monitoring well coordinates
   - TOC / DTW / groundwater elevation
   - sample dates
   - analyte concentrations
6. The importer writes normalized `Well` and `SampleEvent` rows.
7. The job stores a summary and any unresolved field mappings.

### SafeShare Ingestion

Desired implementation:

- authenticated fetch from SafeShare or direct upload fallback
- file listing from SafeShare API
- document copy into HydroAutoCA storage
- import job creation per file

Current blocker:

- the McConnell SafeShare resource API requires auth that is not available in this terminal session

### Initial Supported Inputs

- CSV
- XLSX
- tabular PDF only after explicit parser work

## Exhibit Engine

### Separation Of Concerns

- React preview is for authoring and fast feedback
- Python is the authoritative export engine

### Python Stack

- `geopandas`
- `shapely`
- `pyproj`
- `scipy`
- `matplotlib`
- `ezdxf`

### ExhibitSpec

Every export job should be driven by a persisted `ExhibitSpec`:

- project id
- exhibit type
- paper size
- orientation
- CRS / SRID
- viewport extent or center/scale/rotation
- layer toggles
- contour interval
- symbology preset
- title block template
- notes block

### Output Types

- 8.5x11 portrait PDF
- 8.5x11 landscape PDF
- 11x17 landscape PDF
- DXF with model space geometry and paper space layouts

## Title Block System

### Principle

Title blocks should be templates plus data, not hard-coded SVG art.

### Needed Templates

- Letter portrait map exhibit
- Letter landscape report sheet
- Tabloid landscape map exhibit
- Hydrograph sheet

### Data Fields

- consultant branding
- client name
- project/site name
- project address
- figure title
- job number
- date
- drawn by
- checked by
- revision rows
- sheet number and total

## API Surface

### Existing / Incremental

- `GET /api/session`
- `GET /api/projects`
- `POST /api/projects`
- `GET /api/projects/:projectId`
- `PATCH /api/projects/:projectId`
- `POST /api/projects/:projectId/wells`
- `PATCH /api/wells/:wellId`
- `POST /api/wells/:wellId/samples`

### Next APIs

- `POST /api/projects/:projectId/documents`
- `POST /api/projects/:projectId/imports`
- `GET /api/projects/:projectId/imports`
- `POST /api/projects/:projectId/exhibits`
- `GET /api/export-jobs/:jobId`
- `GET /api/export-jobs/:jobId/download`

## McConnell Test Project

### What should happen

- create project: `McConnell`
- attach uploaded source documents from SafeShare
- import monitoring well data into normalized tables
- generate first potentiometric and isoconcentration exhibits

### What is ready now

- backend foundation for shared org/project data
- schema support for source documents and import jobs

### What is still required

- authenticated access to the McConnell SafeShare files, or the files copied into this workspace
- import parser implementation for the actual file format

## Recommended Build Sequence

1. Land the schema and org/project membership model.
2. Add real login and invite flow.
3. Add source document storage and import jobs.
4. Build CSV/XLSX import for wells and sample events.
5. Build Python exhibit worker and `ExhibitSpec`.
6. Replace browser DXF generation with server-side exports.
7. Add template-driven title blocks and sheet presets.

## Operational Notes

- Keep PostgreSQL and storage persistent now, even behind the tunnel.
- Treat every project and document row as production data already.
- Keep development header auth only as a bypass, not as the long-term login system.
- For handoff, migration is straightforward if the DB and storage are already authoritative.
