// Excel Parser and Validation layer
const excelParser = (() => {
    // Utility to parse availability strings
    // Format e.g., "Monday-Friday 9:00 AM-5:00 PM; Saturday 10:00 AM-2:00 PM"
    function validateAvailabilityString(str) {
        if (!str || typeof str !== 'string') return false;
        const slots = str.split(';').map(s => s.trim());
        for (const slot of slots) {
            if (!slot) continue;
            // Match "Day-Day Time-Time" or "Day Time-Time"
            // Days: Monday, Tuesday, Wednesday, Thursday, Friday, Saturday, Sunday (or short forms like Mon, Tue, etc.)
            // Time: e.g. 9:00 AM-5:00 PM or 09:00-17:00
            const dayPattern = /^[a-zA-Z]+(-[a-zA-Z]+)?/;
            const timePattern = /\d{1,2}(:\d{2})?\s*(AM|PM)?\s*-\s*\d{1,2}(:\d{2})?\s*(AM|PM)?/i;
            
            if (!dayPattern.test(slot) || !slot.match(timePattern)) {
                return false;
            }
        }
        return true;
    }

    function parseWorkbook(file, callback) {
        const reader = new FileReader();
        reader.onload = function(e) {
            try {
                const data = new Uint8Array(e.target.result);
                const workbook = XLSX.read(data, { type: 'array' });
                const result = validateAndExtract(workbook);
                callback(result);
            } catch (err) {
                callback({
                    success: false,
                    errors: [{
                        sheet: "File Access",
                        row: "N/A",
                        column: "N/A",
                        value: "N/A",
                        reason: "Failed to read the Excel file. It may be corrupt or encrypted. " + err.message
                    }]
                });
            }
        };
        reader.readAsArrayBuffer(file);
    }

    function validateAndExtract(workbook) {
        const errors = [];
        
        // 1. Sheet presence validation
        const requiredSheets = ["Resources", "Tasks", "Constraints"];
        for (const sheetName of requiredSheets) {
            if (!workbook.SheetNames.includes(sheetName)) {
                errors.push({
                    sheet: "Workbook Structure",
                    row: "N/A",
                    column: "Sheet Missing",
                    value: sheetName,
                    reason: `Sheet '${sheetName}' is missing. Please ensure your workbook has Resources, Tasks, and Constraints sheets.`
                });
            }
        }

        if (errors.length > 0) {
            return { success: false, errors };
        }

        // Extract JSON data
        const resourcesRaw = XLSX.utils.sheet_to_json(workbook.Sheets["Resources"]);
        const tasksRaw = XLSX.utils.sheet_to_json(workbook.Sheets["Tasks"]);
        const constraintsRaw = XLSX.utils.sheet_to_json(workbook.Sheets["Constraints"]);

        // 2. Validate Resources
        const resources = [];
        const seenResourceIds = new Set();
        const validResourceHeaders = ["Resource_ID", "Resource_Name", "Category", "Skills", "Availability", "Max_Hours_Per_Day"];

        resourcesRaw.forEach((row, idx) => {
            const excelRow = idx + 2; // 1-based index + header row
            
            // Check missing required cells
            validResourceHeaders.forEach(header => {
                if (row[header] === undefined || row[header] === null || String(row[header]).trim() === "") {
                    errors.push({
                        sheet: "Resources",
                        row: excelRow,
                        column: header,
                        value: "Empty Cell",
                        reason: `Field '${header}' is required and cannot be blank.`
                    });
                }
            });

            if (row.Resource_ID) {
                const resId = String(row.Resource_ID).trim();
                if (seenResourceIds.has(resId)) {
                    errors.push({
                        sheet: "Resources",
                        row: excelRow,
                        column: "Resource_ID",
                        value: resId,
                        reason: "Duplicate Resource_ID. Each resource must have a unique ID."
                    });
                }
                seenResourceIds.add(resId);
            }

            if (row.Max_Hours_Per_Day !== undefined) {
                const maxHours = Number(row.Max_Hours_Per_Day);
                if (isNaN(maxHours) || maxHours <= 0 || maxHours > 24) {
                    errors.push({
                        sheet: "Resources",
                        row: excelRow,
                        column: "Max_Hours_Per_Day",
                        value: row.Max_Hours_Per_Day,
                        reason: "Max_Hours_Per_Day must be a positive number between 0.1 and 24 hours."
                    });
                }
            }

            if (row.Availability && !validateAvailabilityString(row.Availability)) {
                errors.push({
                    sheet: "Resources",
                    row: excelRow,
                    column: "Availability",
                    value: row.Availability,
                    reason: "Invalid availability format. E.g., 'Monday-Friday 9:00 AM-5:00 PM; Saturday 10:00 AM-2:00 PM'."
                });
            }

            if (errors.length === 0 || !errors.some(e => e.sheet === "Resources" && e.row === excelRow)) {
                resources.push({
                    id: String(row.Resource_ID).trim(),
                    name: String(row.Resource_Name).trim(),
                    category: String(row.Category).trim(),
                    skills: String(row.Skills).split(',').map(s => s.trim().toLowerCase()).filter(Boolean),
                    availabilityStr: String(row.Availability).trim(),
                    maxHours: Number(row.Max_Hours_Per_Day)
                });
            }
        });

        // 3. Validate Tasks
        const tasks = [];
        const seenTaskIds = new Set();
        const validTaskHeaders = ["Task_ID", "Task_Name", "Duration", "Required_Skill", "Priority", "Preferred_Time"];

        tasksRaw.forEach((row, idx) => {
            const excelRow = idx + 2;

            validTaskHeaders.forEach(header => {
                if (row[header] === undefined || row[header] === null || String(row[header]).trim() === "") {
                    errors.push({
                        sheet: "Tasks",
                        row: excelRow,
                        column: header,
                        value: "Empty Cell",
                        reason: `Field '${header}' is required and cannot be blank.`
                    });
                }
            });

            if (row.Task_ID) {
                const taskId = String(row.Task_ID).trim();
                if (seenTaskIds.has(taskId)) {
                    errors.push({
                        sheet: "Tasks",
                        row: excelRow,
                        column: "Task_ID",
                        value: taskId,
                        reason: "Duplicate Task_ID. Each task must have a unique ID."
                    });
                }
                seenTaskIds.add(taskId);
            }

            if (row.Duration !== undefined) {
                const duration = Number(row.Duration);
                if (isNaN(duration) || duration <= 0) {
                    errors.push({
                        sheet: "Tasks",
                        row: excelRow,
                        column: "Duration",
                        value: row.Duration,
                        reason: "Duration must be a positive integer in minutes."
                    });
                }
            }

            if (row.Priority) {
                const prio = String(row.Priority).trim().toLowerCase();
                if (prio !== "high" && prio !== "medium" && prio !== "low") {
                    errors.push({
                        sheet: "Tasks",
                        row: excelRow,
                        column: "Priority",
                        value: row.Priority,
                        reason: "Priority must be one of: High, Medium, Low."
                    });
                }
            }

            if (row.Preferred_Time) {
                const pref = String(row.Preferred_Time).trim().toLowerCase();
                const validPref = ["morning", "afternoon", "evening", "any"];
                const isTimeRange = pref.match(/\d{1,2}(:\d{2})?\s*(AM|PM)?\s*-\s*\d{1,2}(:\d{2})?\s*(AM|PM)?/i);
                if (!validPref.includes(pref) && !isTimeRange) {
                    errors.push({
                        sheet: "Tasks",
                        row: excelRow,
                        column: "Preferred_Time",
                        value: row.Preferred_Time,
                        reason: "Preferred_Time must be: 'Morning', 'Afternoon', 'Evening', 'Any', or a time range like '9:00 AM-1:00 PM'."
                    });
                }
            }

            // Verify task required skill has at least one resource matching it
            if (row.Required_Skill && resources.length > 0) {
                const reqSkill = String(row.Required_Skill).trim().toLowerCase();
                const skillRepresented = resources.some(r => r.skills.includes(reqSkill));
                if (!skillRepresented) {
                    errors.push({
                        sheet: "Tasks",
                        row: excelRow,
                        column: "Required_Skill",
                        value: row.Required_Skill,
                        reason: `No resource has the required skill '${row.Required_Skill}'. Check Resources sheet.`
                    });
                }
            }

            if (errors.length === 0 || !errors.some(e => e.sheet === "Tasks" && e.row === excelRow)) {
                tasks.push({
                    id: String(row.Task_ID).trim(),
                    name: String(row.Task_Name).trim(),
                    duration: Number(row.Duration),
                    requiredSkill: String(row.Required_Skill).trim().toLowerCase(),
                    priority: String(row.Priority).trim().toLowerCase(),
                    preferredTime: String(row.Preferred_Time).trim()
                });
            }
        });

        // 4. Validate Constraints
        const constraints = [];
        const validConstraintHeaders = ["Constraint_Type", "Constraint_Value"];
        const validConstraintTypes = [
            "Mandatory_Break_Duration",
            "Mandatory_Break_After_Hours",
            "Shift_Start_Time",
            "Shift_End_Time",
            "Working_Days",
            "Resource_Unavailability"
        ];

        constraintsRaw.forEach((row, idx) => {
            const excelRow = idx + 2;

            validConstraintHeaders.forEach(header => {
                if (row[header] === undefined || row[header] === null || String(row[header]).trim() === "") {
                    errors.push({
                        sheet: "Constraints",
                        row: excelRow,
                        column: header,
                        value: "Empty Cell",
                        reason: `Field '${header}' is required and cannot be blank.`
                    });
                }
            });

            if (row.Constraint_Type) {
                const cType = String(row.Constraint_Type).trim();
                if (!validConstraintTypes.includes(cType)) {
                    errors.push({
                        sheet: "Constraints",
                        row: excelRow,
                        column: "Constraint_Type",
                        value: cType,
                        reason: `Invalid Constraint_Type. Must be one of: ${validConstraintTypes.join(', ')}`
                    });
                }
            }

            if (errors.length === 0 || !errors.some(e => e.sheet === "Constraints" && e.row === excelRow)) {
                constraints.push({
                    type: String(row.Constraint_Type).trim(),
                    value: String(row.Constraint_Value).trim()
                });
            }
        });

        if (errors.length > 0) {
            return { success: false, errors };
        }

        return {
            success: true,
            data: {
                resources,
                tasks,
                constraints
            }
        };
    }

    return {
        parse: parseWorkbook
    };
})();
window.excelParser = excelParser;
