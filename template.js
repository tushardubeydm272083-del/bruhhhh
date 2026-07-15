// Template generator for OptiSched
const excelTemplate = (() => {
    function downloadTemplate() {
        const wb = XLSX.utils.book_new();

        // 1. Resources Sheet
        const resourcesData = [
            {
                Resource_ID: "R001",
                Resource_Name: "Dr. Smith",
                Category: "Doctor",
                Skills: "Cardiology, Pediatrics",
                Availability: "Monday-Friday 9:00 AM-5:00 PM",
                Max_Hours_Per_Day: 8
            },
            {
                Resource_ID: "R002",
                Resource_Name: "Dr. Adams",
                Category: "Doctor",
                Skills: "Pediatrics, ICU",
                Availability: "Monday-Wednesday 10:00 AM-6:00 PM; Saturday 9:00 AM-1:00 PM",
                Max_Hours_Per_Day: 8
            },
            {
                Resource_ID: "R003",
                Resource_Name: "Nurse Higgins",
                Category: "Nurse",
                Skills: "ICU, Triage",
                Availability: "Monday-Friday 8:00 AM-4:00 PM",
                Max_Hours_Per_Day: 8
            }
        ];
        const wsResources = XLSX.utils.json_to_sheet(resourcesData);
        XLSX.utils.book_append_sheet(wb, wsResources, "Resources");

        // 2. Tasks Sheet
        const tasksData = [
            {
                Task_ID: "T001",
                Task_Name: "Cardiology Patient Review",
                Duration: 45, // in minutes
                Required_Skill: "Cardiology",
                Priority: "High",
                Preferred_Time: "Morning"
            },
            {
                Task_ID: "T002",
                Task_Name: "ICU Shift Coverage",
                Duration: 240, // in minutes (4 hours)
                Required_Skill: "ICU",
                Priority: "High",
                Preferred_Time: "Morning"
            },
            {
                Task_ID: "T003",
                Task_Name: "Pediatric Consultation",
                Duration: 30, // in minutes
                Required_Skill: "Pediatrics",
                Priority: "Medium",
                Preferred_Time: "Afternoon"
            },
            {
                Task_ID: "T004",
                Task_Name: "Routine Triage Walk-in",
                Duration: 60, // in minutes
                Required_Skill: "Triage",
                Priority: "Low",
                Preferred_Time: "Afternoon"
            },
            {
                Task_ID: "T005",
                Task_Name: "Emergency Heart Scan",
                Duration: 90, // in minutes
                Required_Skill: "Cardiology",
                Priority: "High",
                Preferred_Time: "Any"
            }
        ];
        const wsTasks = XLSX.utils.json_to_sheet(tasksData);
        XLSX.utils.book_append_sheet(wb, wsTasks, "Tasks");

        // 3. Constraints Sheet
        const constraintsData = [
            { Constraint_Type: "Mandatory_Break_Duration", Constraint_Value: 30 },
            { Constraint_Type: "Mandatory_Break_After_Hours", Constraint_Value: 4 },
            { Constraint_Type: "Shift_Start_Time", Constraint_Value: "08:00 AM" },
            { Constraint_Type: "Shift_End_Time", Constraint_Value: "08:00 PM" },
            { Constraint_Type: "Working_Days", Constraint_Value: "Monday, Tuesday, Wednesday, Thursday, Friday, Saturday" },
            { Constraint_Type: "Resource_Unavailability", Constraint_Value: "R001: Wednesday 12:00 PM-2:00 PM" }
        ];
        const wsConstraints = XLSX.utils.json_to_sheet(constraintsData);
        XLSX.utils.book_append_sheet(wb, wsConstraints, "Constraints");

        // Export file
        XLSX.writeFile(wb, "optisched_timetable_template.xlsx");
    }

    return {
        download: downloadTemplate
    };
})();
window.excelTemplate = excelTemplate;
