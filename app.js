// App Controller & DOM Binder
document.addEventListener("DOMContentLoaded", () => {
    // Initialize Lucide Icons
    lucide.createIcons();

    // App State
    let uploadedData = null;
    let generatedSchedule = null;

    // DOM Elements
    const btnHowToUse = document.getElementById("btn-how-to-use");
    const howToUseModal = document.getElementById("how-to-use-modal");
    const btnCloseModal = document.getElementById("btn-close-modal");
    const btnModalGotIt = document.getElementById("btn-modal-got-it");

    const btnDownloadTemplate = document.getElementById("btn-download-template");
    const fileInput = document.getElementById("file-input");
    const dropzone = document.getElementById("excel-dropzone");
    const fileInfo = document.getElementById("file-info");
    const fileNameText = document.getElementById("file-name-text");
    const btnRemoveFile = document.getElementById("btn-remove-file");

    const cardStats = document.getElementById("stats-card");
    const statResources = document.getElementById("stat-resources");
    const statTasks = document.getElementById("stat-tasks");
    const statConstraints = document.getElementById("stat-constraints");

    const cardAction = document.getElementById("action-card");
    const btnGenerate = document.getElementById("btn-generate");
    const solverLoader = document.getElementById("solver-loader");
    const selectHorizon = document.getElementById("select-horizon");

    const validationPanel = document.getElementById("validation-error-panel");
    const validationErrorsTbody = document.getElementById("validation-errors-tbody");

    const resultsSection = document.getElementById("results-section");
    const tabBtns = document.querySelectorAll(".tab-btn");
    const tabContents = document.querySelectorAll(".tab-content");
    const violationsBadge = document.getElementById("violations-count-badge");
    const btnExportExcel = document.getElementById("btn-export-excel");

    const filterResource = document.getElementById("filter-resource");
    const timetableViewContainer = document.getElementById("timetable-view-container");

    const metricViolationsCount = document.getElementById("metric-violations-count");
    const violationsTbody = document.getElementById("violations-tbody");

    // Inspector Raw Tables
    const insTabBtns = document.querySelectorAll(".ins-tab-btn");
    const insTabContents = document.querySelectorAll(".inspector-content");
    const tableRawResources = document.getElementById("table-raw-resources");
    const tableRawTasks = document.getElementById("table-raw-tasks");
    const tableRawConstraints = document.getElementById("table-raw-constraints");

    // 1. Modal Dialog Logic
    btnHowToUse.addEventListener("click", () => {
        howToUseModal.style.display = "flex";
    });
    const closeModal = () => {
        howToUseModal.style.display = "none";
    };
    btnCloseModal.addEventListener("click", closeModal);
    btnModalGotIt.addEventListener("click", closeModal);
    howToUseModal.addEventListener("click", (e) => {
        if (e.target === howToUseModal) closeModal();
    });

    // 2. Download Template Action
    btnDownloadTemplate.addEventListener("click", () => {
        excelTemplate.download();
    });

    // 3. Dropzone & File Selection Handlers
    dropzone.addEventListener("click", () => {
        fileInput.click();
    });

    dropzone.addEventListener("dragover", (e) => {
        e.preventDefault();
        dropzone.classList.add("dragover");
    });

    dropzone.addEventListener("dragleave", () => {
        dropzone.classList.remove("dragover");
    });

    dropzone.addEventListener("drop", (e) => {
        e.preventDefault();
        dropzone.classList.remove("dragover");
        if (e.dataTransfer.files.length > 0) {
            handleFile(e.dataTransfer.files[0]);
        }
    });

    fileInput.addEventListener("change", (e) => {
        if (e.target.files.length > 0) {
            handleFile(e.target.files[0]);
        }
    });

    btnRemoveFile.addEventListener("click", (e) => {
        e.stopPropagation();
        resetAppState();
    });

    // Main file processor
    function handleFile(file) {
        if (!file.name.endsWith(".xlsx")) {
            alert("Please upload a valid Excel (.xlsx) file.");
            return;
        }

        resetAppState();
        fileNameText.textContent = file.name;
        dropzone.style.display = "none";
        fileInfo.style.display = "flex";

        excelParser.parse(file, (result) => {
            if (result.success) {
                uploadedData = result.data;
                showWorkbookSummary(uploadedData);
                validationPanel.style.display = "none";
            } else {
                showValidationErrors(result.errors);
                resetAppState(true); // reset data but keep file name/badge showing
            }
        });
    }

    function resetAppState(keepFileDetails = false) {
        uploadedData = null;
        generatedSchedule = null;
        resultsSection.style.display = "none";
        
        statResources.textContent = "-";
        statTasks.textContent = "-";
        statConstraints.textContent = "-";
        
        cardStats.classList.add("disabled");
        cardAction.classList.add("disabled");
        btnGenerate.style.display = "inline-flex";
        solverLoader.style.display = "none";

        if (!keepFileDetails) {
            fileInput.value = "";
            fileInfo.style.display = "none";
            dropzone.style.display = "flex";
            validationPanel.style.display = "none";
        }
    }

    function showValidationErrors(errors) {
        validationErrorsTbody.innerHTML = "";
        errors.forEach(err => {
            const tr = document.createElement("tr");
            tr.innerHTML = `
                <td><strong>${err.sheet}</strong></td>
                <td>Row ${err.row}</td>
                <td><code>${err.column}</code></td>
                <td>${err.value}</td>
                <td><span style="color: var(--danger); font-weight:500;">${err.reason}</span></td>
            `;
            validationErrorsTbody.appendChild(tr);
        });
        validationPanel.style.display = "block";
    }

    function showWorkbookSummary(data) {
        statResources.textContent = data.resources.length;
        statTasks.textContent = data.tasks.length;
        statConstraints.textContent = data.constraints.length;

        cardStats.classList.remove("disabled");
        cardAction.classList.remove("disabled");

        populateRawInspector(data);
    }

    // 4. Generate Schedule Solver Trigger
    btnGenerate.addEventListener("click", () => {
        if (!uploadedData) return;

        btnGenerate.style.display = "none";
        solverLoader.style.display = "flex";
        resultsSection.style.display = "none";

        // Simulated processing time so transitions feel natural and clear to the user
        setTimeout(() => {
            try {
                const solution = schedulerEngine.solve(uploadedData, {
                    horizon: selectHorizon.value
                });
                generatedSchedule = solution;
                renderScheduleResults(solution);
            } catch (err) {
                alert("An error occurred during scheduling: " + err.message);
                btnGenerate.style.display = "inline-flex";
                solverLoader.style.display = "none";
            }
        }, 800);
    });

    // 5. Visual Rendering and Tabs
    tabBtns.forEach(btn => {
        btn.addEventListener("click", () => {
            tabBtns.forEach(b => b.classList.remove("active"));
            tabContents.forEach(c => c.classList.remove("active"));
            
            btn.classList.add("active");
            document.getElementById(`tab-${btn.dataset.tab}`).classList.add("active");
        });
    });

    insTabBtns.forEach(btn => {
        btn.addEventListener("click", () => {
            insTabBtns.forEach(b => b.classList.remove("active"));
            insTabContents.forEach(c => c.classList.remove("active"));

            btn.classList.add("active");
            document.getElementById(`ins-tab-${btn.dataset.insTab}`).classList.add("active");
        });
    });

    function renderScheduleResults(solution) {
        btnGenerate.style.display = "inline-flex";
        solverLoader.style.display = "none";
        resultsSection.style.display = "block";

        // Violations count
        const vCount = solution.violations.length;
        violationsBadge.textContent = vCount;
        violationsBadge.style.display = vCount > 0 ? "inline-block" : "none";
        metricViolationsCount.textContent = vCount;

        // Render resource select filter list
        filterResource.innerHTML = '<option value="all">Show All Resources</option>';
        uploadedData.resources.forEach(r => {
            const opt = document.createElement("option");
            opt.value = r.id;
            opt.textContent = `${r.name} (${r.category})`;
            filterResource.appendChild(opt);
        });

        // Setup filter listener
        filterResource.onchange = () => {
            drawTimetables(solution.timetable, filterResource.value);
        };

        drawTimetables(solution.timetable, "all");
        drawViolationsTable(solution.violations);

        // Smooth scroll to results
        resultsSection.scrollIntoView({ behavior: 'smooth' });
    }

    const DAYS_ORDER = [1, 2, 3, 4, 5, 6, 0]; // Mon, Tue, Wed, Thu, Fri, Sat, Sun
    const DAYS_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

    function drawTimetables(timetable, filterRes) {
        timetableViewContainer.innerHTML = "";

        // Group assignments by resource
        const resourceMap = {};
        uploadedData.resources.forEach(r => {
            if (filterRes === "all" || r.id === filterRes) {
                resourceMap[r.id] = {
                    info: r,
                    slots: []
                };
            }
        });

        timetable.forEach(slot => {
            if (resourceMap[slot.resourceId]) {
                resourceMap[slot.resourceId].slots.push(slot);
            }
        });

        // Draw cards
        Object.keys(resourceMap).forEach(rId => {
            const resObj = resourceMap[rId];
            const card = document.createElement("div");
            card.className = "timetable-card";

            const totalHours = (resObj.slots.reduce((sum, s) => sum + (s.endMin - s.startMin), 0) / 60).toFixed(1);

            card.innerHTML = `
                <div class="timetable-card-header">
                    <h3>${resObj.info.name} <span class="tagline">(${resObj.info.category})</span></h3>
                    <div class="timetable-card-meta">
                        <span>Skills: ${resObj.info.skills.join(', ')}</span> | 
                        <span>Scheduled: <strong>${totalHours} hrs</strong> / limit ${resObj.info.maxHours}h</span>
                    </div>
                </div>
                <div class="timetable-week-grid"></div>
            `;

            const grid = card.querySelector(".timetable-week-grid");
            
            // Draw each active day column
            const horizon = selectHorizon.value;
            const activeDays = horizon === 'weekdays' ? [1, 2, 3, 4, 5] : DAYS_ORDER;

            activeDays.forEach(dayIndex => {
                const dayCol = document.createElement("div");
                dayCol.className = "timetable-day-column";
                dayCol.innerHTML = `<div class="day-header">${DAYS_NAMES[dayIndex].substring(0, 3)}</div>`;

                // Find slots for this day
                const daySlots = resObj.slots.filter(s => s.day === dayIndex).sort((a, b) => a.startMin - b.startMin);

                if (daySlots.length === 0) {
                    dayCol.innerHTML += `<div class="empty-day-state">No Tasks</div>`;
                } else {
                    daySlots.forEach(slot => {
                        const slotEl = document.createElement("div");
                        const prioClass = slot.isViolation ? "priority-conflict" : `priority-${slot.priority}`;
                        slotEl.className = `task-slot ${prioClass}`;
                        
                        slotEl.innerHTML = `
                            <span class="slot-time">${slot.startTime} - ${slot.endTime}</span>
                            <span class="slot-title">${slot.taskName}</span>
                            <span class="slot-details">
                                <i data-lucide="tag" style="width: 10px; height: 10px;"></i>
                                ID: ${slot.taskId}
                            </span>
                            ${slot.isViolation ? `
                                <div class="slot-violation-indicator" title="${slot.violationReason}">
                                    <i data-lucide="alert-circle" style="width: 11px; height: 11px;"></i>
                                    <span>Conflict Adjusted</span>
                                </div>
                            ` : ''}
                        `;
                        dayCol.appendChild(slotEl);
                    });
                }
                grid.appendChild(dayCol);
            });

            timetableViewContainer.appendChild(card);
        });

        // Initialize dynamically created Lucide icons inside cards
        lucide.createIcons();
    }

    function drawViolationsTable(violations) {
        violationsTbody.innerHTML = "";
        if (violations.length === 0) {
            violationsTbody.innerHTML = `
                <tr>
                    <td colspan="5" style="text-align: center; color: var(--success); font-weight: 600; padding: 24px;">
                        🎉 All constraints fully satisfied! Optimal schedule generated without any relaxations.
                    </td>
                </tr>
            `;
            return;
        }

        violations.forEach(v => {
            const tr = document.createElement("tr");
            tr.innerHTML = `
                <td>
                    <span class="badge-severity ${v.severity}">
                        ${v.severity.toUpperCase()}
                    </span>
                </td>
                <td><strong>${v.taskId}</strong> - ${v.taskName}</td>
                <td>${v.resourceName}</td>
                <td><code style="background-color: hsl(220,10%,95%); padding:2px 6px; border-radius:3px;">${v.constraintType}</code></td>
                <td><span style="font-weight: 500;">${v.reason}</span></td>
            `;
            violationsTbody.appendChild(tr);
        });
    }

    function populateRawInspector(data) {
        // Resources Table
        tableRawResources.innerHTML = `
            <thead>
                <tr>
                    <th>Resource ID</th>
                    <th>Name</th>
                    <th>Category</th>
                    <th>Skills</th>
                    <th>Availability Window</th>
                    <th>Max Hours/Day</th>
                </tr>
            </thead>
            <tbody>
                ${data.resources.map(r => `
                    <tr>
                        <td><strong>${r.id}</strong></td>
                        <td>${r.name}</td>
                        <td>${r.category}</td>
                        <td>${r.skills.join(', ')}</td>
                        <td><code>${r.availabilityStr}</code></td>
                        <td>${r.maxHours}</td>
                    </tr>
                `).join('')}
            </tbody>
        `;

        // Tasks Table
        tableRawTasks.innerHTML = `
            <thead>
                <tr>
                    <th>Task ID</th>
                    <th>Name</th>
                    <th>Duration</th>
                    <th>Required Skill</th>
                    <th>Priority</th>
                    <th>Preferred Shift</th>
                </tr>
            </thead>
            <tbody>
                ${data.tasks.map(t => `
                    <tr>
                        <td><strong>${t.id}</strong></td>
                        <td>${t.name}</td>
                        <td>${t.duration} mins</td>
                        <td>${t.requiredSkill}</td>
                        <td><span style="text-transform: capitalize; font-weight:600;">${t.priority}</span></td>
                        <td>${t.preferredTime}</td>
                    </tr>
                `).join('')}
            </tbody>
        `;

        // Constraints Table
        tableRawConstraints.innerHTML = `
            <thead>
                <tr>
                    <th>Constraint Type</th>
                    <th>Rule Value</th>
                </tr>
            </thead>
            <tbody>
                ${data.constraints.map(c => `
                    <tr>
                        <td><strong>${c.type}</strong></td>
                        <td><code>${c.value}</code></td>
                    </tr>
                `).join('')}
            </tbody>
        `;
    }

    // 6. Export Timetable to Excel Action
    btnExportExcel.addEventListener("click", () => {
        if (!generatedSchedule) return;

        const wb = XLSX.utils.book_new();

        // Prepare Schedule Sheet data
        const scheduleExport = generatedSchedule.timetable.map(slot => ({
            Task_ID: slot.taskId,
            Task_Name: slot.taskName,
            Resource_ID: slot.resourceId,
            Resource_Name: slot.resourceName,
            Day: DAYS_NAMES[slot.day],
            Start_Time: slot.startTime,
            End_Time: slot.endTime,
            Priority: slot.priority,
            Is_Violation: slot.isViolation ? "YES" : "NO",
            Violation_Reason: slot.violationReason || "N/A"
        }));

        const wsSchedule = XLSX.utils.json_to_sheet(scheduleExport);
        XLSX.utils.book_append_sheet(wb, wsSchedule, "Generated Schedule");

        // Prepare Violations Sheet data
        const violationsExport = generatedSchedule.violations.map(v => ({
            Severity: v.severity.toUpperCase(),
            Task_ID: v.taskId,
            Task_Name: v.taskName,
            Resource_Name: v.resourceName,
            Constraint_Type: v.constraintType,
            Reason: v.reason
        }));

        const wsViolations = XLSX.utils.json_to_sheet(violationsExport);
        XLSX.utils.book_append_sheet(wb, wsViolations, "Violations Log");

        XLSX.writeFile(wb, "optisched_optimized_timetable.xlsx");
    });
});
