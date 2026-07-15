// Scheduling Engine Algorithm (CSP & Heuristics)
const schedulerEngine = (() => {
    // Utility: Convert "09:00 AM" or "17:00" to minutes from midnight
    function parseTimeToMinutes(timeStr) {
        if (!timeStr) return 0;
        const cleaned = timeStr.trim().toUpperCase();
        
        // Check for AM/PM format
        const ampmMatch = cleaned.match(/^(\d{1,2}):?(\d{2})?\s*(AM|PM)$/);
        if (ampmMatch) {
            let hours = parseInt(ampmMatch[1], 10);
            const minutes = ampmMatch[2] ? parseInt(ampmMatch[2], 10) : 0;
            const ampm = ampmMatch[3];
            
            if (ampm === "PM" && hours < 12) hours += 12;
            if (ampm === "AM" && hours === 12) hours = 0;
            
            return hours * 60 + minutes;
        }

        // Check for 24h format "HH:MM" or "HH"
        const standardMatch = cleaned.match(/^(\d{1,2}):?(\d{2})?$/);
        if (standardMatch) {
            const hours = parseInt(standardMatch[1], 10);
            const minutes = standardMatch[2] ? parseInt(standardMatch[2], 10) : 0;
            return hours * 60 + minutes;
        }

        return 0;
    }

    // Utility: Convert minutes back to readable AM/PM format
    function minutesToTimeString(minutes) {
        let hours = Math.floor(minutes / 60);
        const mins = minutes % 60;
        const ampm = hours >= 12 ? "PM" : "AM";
        
        hours = hours % 12;
        if (hours === 0) hours = 12;
        
        const minsStr = mins < 10 ? "0" + mins : mins;
        return `${hours}:${minsStr} ${ampm}`;
    }

    const DAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
    
    function getDayIndex(dayName) {
        return DAYS.indexOf(dayName.trim().toLowerCase());
    }

    // Parses availability like "Monday-Friday 9:00 AM-5:00 PM; Saturday 10:00 AM-2:00 PM"
    function parseAvailability(availStr) {
        const availability = {};
        // Initialize all days as unavailable
        for (let i = 0; i < 7; i++) {
            availability[i] = [];
        }

        if (!availStr) return availability;

        const clauses = availStr.split(';').map(c => c.trim());
        clauses.forEach(clause => {
            if (!clause) return;
            
            // Separate days and times
            const match = clause.match(/^([a-zA-Z\s-]+)\s+(\d{1,2}(?::\d{2})?\s*(?:AM|PM)?\s*-\s*\d{1,2}(?::\d{2})?\s*(?:AM|PM)?)$/i);
            if (!match) return;

            const daysPart = match[1].trim().toLowerCase();
            const timePart = match[2].trim();

            // Extract time ranges
            const times = timePart.split('-').map(t => parseTimeToMinutes(t));
            if (times.length !== 2) return;
            const [startMin, endMin] = times;

            // Extract days
            let targetDays = [];
            if (daysPart.includes('-')) {
                const parts = daysPart.split('-').map(d => d.trim());
                const startDayIdx = getDayIndex(parts[0]);
                const endDayIdx = getDayIndex(parts[1]);
                if (startDayIdx !== -1 && endDayIdx !== -1) {
                    let cur = startDayIdx;
                    while (cur !== endDayIdx) {
                        targetDays.push(cur);
                        cur = (cur + 1) % 7;
                    }
                    targetDays.push(endDayIdx);
                }
            } else {
                const dayIdx = getDayIndex(daysPart);
                if (dayIdx !== -1) targetDays.push(dayIdx);
            }

            targetDays.forEach(day => {
                availability[day].push({ start: startMin, end: endMin });
            });
        });

        return availability;
    }

    // Main solver
    function solve(data, options = { horizon: 'weekly' }) {
        const resources = data.resources;
        const tasks = data.tasks;
        const constraints = data.constraints;

        const violations = [];
        const timetable = []; // Elements: { taskId, taskName, resourceId, resourceName, day, startTime, endTime, priority, isViolation, violationReason }

        // Parse global constraints
        let shiftStart = parseTimeToMinutes("08:00 AM");
        let shiftEnd = parseTimeToMinutes("08:00 PM");
        let breakDuration = 0;
        let breakAfterHours = 24; // Infinity default
        let workingDays = [1, 2, 3, 4, 5]; // Mon - Fri default

        constraints.forEach(c => {
            const val = c.value;
            switch (c.type) {
                case "Shift_Start_Time":
                    shiftStart = parseTimeToMinutes(val);
                    break;
                case "Shift_End_Time":
                    shiftEnd = parseTimeToMinutes(val);
                    break;
                case "Mandatory_Break_Duration":
                    breakDuration = parseInt(val, 10) || 0;
                    break;
                case "Mandatory_Break_After_Hours":
                    breakAfterHours = parseFloat(val) || 24;
                    break;
                case "Working_Days":
                    workingDays = val.split(',').map(d => getDayIndex(d)).filter(idx => idx !== -1);
                    break;
            }
        });

        // Set week bounds
        const activeDays = options.horizon === 'weekdays' ? [1, 2, 3, 4, 5] : workingDays;

        // Pre-parse resources availability and specific unavailability blocks
        const resourcesAvail = {};
        const resourcesUnavail = {}; // Map of resourceId -> list of blocked times (e.g., {day, start, end})

        resources.forEach(r => {
            resourcesAvail[r.id] = parseAvailability(r.availabilityStr);
            resourcesUnavail[r.id] = [];
        });

        // Parse resource-specific unavailability from constraints sheet
        constraints.forEach(c => {
            if (c.type === "Resource_Unavailability") {
                // Format: R001: Wednesday 12:00 PM-2:00 PM
                const match = c.value.match(/^([a-zA-Z0-9]+):\s*([a-zA-Z\s]+)\s+(\d{1,2}(?::\d{2})?\s*(?:AM|PM)?\s*-\s*\d{1,2}(?::\d{2})?\s*(?:AM|PM)?)$/i);
                if (match) {
                    const rId = match[1].trim();
                    const dayName = match[2].trim();
                    const dayIdx = getDayIndex(dayName);
                    const times = match[3].split('-').map(t => parseTimeToMinutes(t));
                    
                    if (resourcesUnavail[rId] && dayIdx !== -1 && times.length === 2) {
                        resourcesUnavail[rId].push({
                            day: dayIdx,
                            start: times[0],
                            end: times[1]
                        });
                    }
                }
            }
        });

        // Sort Tasks by heuristic: Priority (High > Medium > Low), then Duration (longer first), then rarity of skills (fewer resources having the skill)
        const getPriorityScore = (prio) => {
            if (prio === "high") return 3;
            if (prio === "medium") return 2;
            return 1;
        };

        const sortedTasks = [...tasks].sort((a, b) => {
            // Priority
            const pA = getPriorityScore(a.priority);
            const pB = getPriorityScore(b.priority);
            if (pB !== pA) return pB - pA;

            // Duration
            if (b.duration !== a.duration) return b.duration - a.duration;

            // Fallback unique ID ordering for deterministic runs
            return a.id.localeCompare(b.id);
        });

        // Track resource allocation state: resourceId -> day -> list of scheduled blocks { start, end, taskId }
        const allocationState = {};
        resources.forEach(r => {
            allocationState[r.id] = {};
            activeDays.forEach(day => {
                allocationState[r.id][day] = [];
            });
        });

        // Core helper to check overlaps
        function checkOverlap(resourceId, day, start, end) {
            const dayAlloc = allocationState[resourceId][day] || [];
            for (const alloc of dayAlloc) {
                if (start < alloc.end && end > alloc.start) {
                    return true; // Overlap detected
                }
            }
            
            // Check specific unavailability constraints
            const unavail = resourcesUnavail[resourceId] || [];
            for (const block of unavail) {
                if (block.day === day && start < block.end && end > block.start) {
                    return true;
                }
            }
            return false;
        }

        // Helper to check working hours limit
        function checkDailyLimit(resourceId, day, duration) {
            const r = resources.find(res => res.id === resourceId);
            const limitMins = r.maxHours * 60;
            const dayAlloc = allocationState[resourceId][day] || [];
            const currentTotal = dayAlloc.reduce((sum, block) => sum + (block.end - block.start), 0);
            return (currentTotal + duration) <= limitMins;
        }

        // Helper to check preferred times matching
        function matchesPreferredTime(preferredTime, startMin) {
            const pref = preferredTime.toLowerCase();
            if (pref === "any") return true;
            if (pref === "morning") return startMin >= 480 && startMin < 720; // 08:00 AM - 12:00 PM
            if (pref === "afternoon") return startMin >= 720 && startMin < 960; // 12:00 PM - 04:00 PM
            if (pref === "evening") return startMin >= 960 && startMin < 1200; // 04:00 PM - 08:00 PM
            
            // Custom time range
            const match = pref.match(/^(\d{1,2}(?::\d{2})?\s*(?:am|pm)?)\s*-\s*(\d{1,2}(?::\d{2})?\s*(?:am|pm)?)$/);
            if (match) {
                const rangeStart = parseTimeToMinutes(match[1]);
                const rangeEnd = parseTimeToMinutes(match[2]);
                return startMin >= rangeStart && startMin <= rangeEnd;
            }
            return true;
        }

        // Main scheduling loop
        sortedTasks.forEach(task => {
            const reqSkill = task.requiredSkill;
            const duration = task.duration;

            // Find eligible resources (possess required skill)
            const eligibleResources = resources.filter(r => r.skills.includes(reqSkill));
            
            let bestSlot = null; // { resourceId, day, start, end, score, isViolation, violationReason, level }
            
            // Sort resources by their current total scheduled duration (ascending) to balance load
            const getResourceLoad = (resId) => {
                let total = 0;
                if (allocationState[resId]) {
                    Object.keys(allocationState[resId]).forEach(d => {
                        allocationState[resId][d].forEach(block => {
                            total += (block.end - block.start);
                        });
                    });
                }
                return total;
            };

            
            // Loop through relaxation levels:
            // Level 0: Perfect schedule (no violations, matches preferred time, resource available, max hours OK)
            // Level 1: Relax Preferred Time (any time slot that is valid for resource)
            // Level 2: Relax Max Hours (allow exceeding max daily working hours up to 12h)
            // Level 3: Relax Availability (allow scheduling outside resource's defined hours, but within overall shift bounds)
            // Level 4: Force schedule (schedule at first empty block of first eligible resource, flagging heavy conflict)
            for (let level = 0; level <= 4; level++) {
                if (bestSlot) break;

                const sortedEligible = [...eligibleResources].sort((a, b) => getResourceLoad(a.id) - getResourceLoad(b.id));
                for (const res of sortedEligible) {
                    const resId = res.id;
                    const resName = res.name;
                    const avail = resourcesAvail[resId];

                    for (const day of activeDays) {
                        const dayAvail = avail[day] || [];
                        
                        // Define search windows based on level
                        let searchWindows = [];
                        if (level <= 2) {
                            searchWindows = dayAvail; // Strict resource availability hours
                        } else {
                            searchWindows = [{ start: shiftStart, end: shiftEnd }]; // Full general shift window
                        }

                        for (const window of searchWindows) {
                            // Scan times in 15 minute increments
                            for (let start = window.start; start <= window.end - duration; start += 15) {
                                const end = start + duration;

                                // 1. Double booking checks (always active)
                                if (checkOverlap(resId, day, start, end)) continue;

                                // 2. Daily limit check
                                if (level < 2 && !checkDailyLimit(resId, day, duration)) continue;
                                if (level === 2 && !checkDailyLimit(resId, day, duration)) {
                                    // Check relaxed limit: let them work up to 12 hours
                                    const limitMins = 12 * 60;
                                    const currentTotal = (allocationState[resId][day] || []).reduce((sum, b) => sum + (b.end - b.start), 0);
                                    if ((currentTotal + duration) > limitMins) continue;
                                }

                                // 3. Preferred Time Check
                                if (level === 0 && !matchesPreferredTime(task.preferredTime, start)) continue;

                                // If we reach here, we found a valid slot at this level!
                                // Calculate slot score (higher is better)
                                let score = 0;
                                // Reward matching preferred time
                                if (matchesPreferredTime(task.preferredTime, start)) score += 100;
                                // Reward compact scheduling (scheduling adjacent to existing tasks)
                                const dayAlloc = allocationState[resId][day] || [];
                                const isAdjacent = dayAlloc.some(b => b.end === start || b.start === end);
                                if (isAdjacent) score += 30;
                                // Reward earlier times in the day
                                score += (1440 - start) / 100;

                                // Check violation messages for relaxation levels
                                let isViolation = false;
                                let violationReason = "";
                                if (level === 1 && task.preferredTime.toLowerCase() !== "any") {
                                    isViolation = true;
                                    violationReason = `Relaxed Preferred Time: Assigned to ${resName} on ${DAYS[day]} at ${minutesToTimeString(start)} (Preferred: ${task.preferredTime}).`;
                                } else if (level === 2) {
                                    isViolation = true;
                                    violationReason = `Exceeded Maximum Hours: ${resName} exceeded daily max work limit (${res.maxHours} hrs) to schedule ${task.name}.`;
                                } else if (level === 3) {
                                    isViolation = true;
                                    violationReason = `Off-Hours Schedule: ${resName} scheduled outside regular availability window on ${DAYS[day]}.`;
                                }

                                if (!bestSlot || score > bestSlot.score) {
                                    bestSlot = {
                                        resourceId: resId,
                                        resourceName: resName,
                                        day,
                                        start,
                                        end,
                                        score,
                                        isViolation,
                                        violationReason,
                                        level
                                    };
                                }
                            }
                        }
                    }
                }

                // If Level 4: Force Assignment (completely overloaded)
                if (!bestSlot && level === 4 && eligibleResources.length > 0) {
                    const res = eligibleResources[0];
                    const day = activeDays[0];
                    const start = shiftStart;
                    const end = start + duration;
                    bestSlot = {
                        resourceId: res.id,
                        resourceName: res.name,
                        day,
                        start,
                        end,
                        score: -1000,
                        isViolation: true,
                        violationReason: `Resource Overload Mismatch: Forced scheduling for ${task.name} due to severe constraint conflicts.`,
                        level: 4
                    };
                }
            }

            // Assign slot to state and push to timetable results
            if (bestSlot) {
                allocationState[bestSlot.resourceId][bestSlot.day].push({
                    start: bestSlot.start,
                    end: bestSlot.end,
                    taskId: task.id
                });

                timetable.push({
                    taskId: task.id,
                    taskName: task.name,
                    resourceId: bestSlot.resourceId,
                    resourceName: bestSlot.resourceName,
                    day: bestSlot.day,
                    startTime: minutesToTimeString(bestSlot.start),
                    endTime: minutesToTimeString(bestSlot.end),
                    startMin: bestSlot.start,
                    endMin: bestSlot.end,
                    priority: task.priority,
                    isViolation: bestSlot.isViolation,
                    violationReason: bestSlot.violationReason
                });

                if (bestSlot.isViolation) {
                    violations.push({
                        severity: bestSlot.level >= 3 ? "danger" : "warning",
                        taskId: task.id,
                        taskName: task.name,
                        resourceName: bestSlot.resourceName,
                        constraintType: bestSlot.level === 1 ? "Preferred Time" : (bestSlot.level === 2 ? "Max Hours" : "Availability"),
                        reason: bestSlot.violationReason
                    });
                }
            } else {
                // If absolutely no resource can schedule it (e.g. no resource has the skill)
                violations.push({
                    severity: "danger",
                    taskId: task.id,
                    taskName: task.name,
                    resourceName: "Unassigned",
                    constraintType: "Skill Matching / Resource Lack",
                    reason: `No resource with skill '${reqSkill}' available. Task could not be scheduled.`
                });
            }
        });

        return {
            timetable,
            violations
        };
    }

    return {
        solve,
        minutesToTime: minutesToTimeString
    };
})();
window.schedulerEngine = schedulerEngine;
