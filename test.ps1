$BaseUrl = "http://localhost:5000/api/v1"

# Replace these tokens and IDs before running
$StudentToken = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJ1c2VySWQiOiI2YjE1NDIwZGZkZDllZWI3NDZhZWE5YjAiLCJyb2xlIjoic3R1ZGVudCIsImlhdCI6MTc5NjU1OTA5MywiZXhwIjoxNzk2NTYyNjkzfQ.hXXd-g25sDI3BwfglPgDVxnLSALZk5JD1bWd2ptFvrw"
$InstructorToken = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJ1c2VySWQiOiI2YjEwNjMwOWZhOTk2ZDBiMWQ2ZGI5OWQiLCJyb2xlIjoiaW5zdHJ1Y3RvciIsImlhdCI6MTc5NjU1ODUxNiwiZXhwIjoxNzk2NTYyMTE2fQ.3yfzIbpZ5EckOggZIRD8LNkw_MT0ARk2TOEJxMDnNKk"
$PublishedCourseId = "6b106c6e856217847c6ec5c1"
$DraftCourseId = "6b15508efdd9eeb746aea9b3"
$Lesson1Id = "6b154f5cfdd9eeb746aea9b1"
$Lesson2Id = "6b154fa4fdd9eeb746aea9b2"

$StudentHeaders = @{ Authorization = "Bearer $StudentToken" }
$InstructorHeaders = @{ Authorization = "Bearer $InstructorToken" }

function Invoke-ApiTest {
    param (
        [string]$Name,
        [string]$Method,
        [string]$Uri,
        [hashtable]$Headers = @{},
        [int[]]$ExpectedStatuses
    )

    try {
        $resp = Invoke-WebRequest -Method $Method -Uri $Uri -Headers $Headers -ErrorAction Stop
        $code = [int]$resp.StatusCode
        $body = $resp.Content | ConvertFrom-Json
    }
    catch {
        if ($_.Exception.Response) {
            $code = [int]$_.Exception.Response.StatusCode
            $reader = New-Object System.IO.StreamReader($_.Exception.Response.GetResponseStream())
            $raw = $reader.ReadToEnd()
            $body = if ($raw) { $raw | ConvertFrom-Json } else { $null }
        }
        else {
            Write-Host "[FAIL] $Name -> Network/Request error: $($_.Exception.Message)" -ForegroundColor Red
            return $null
        }
    }

    if ($ExpectedStatuses -contains $code) {
        Write-Host "[PASS] $Name -> HTTP $code" -ForegroundColor Green
    }
    else {
        Write-Host "[FAIL] $Name -> Expected $($ExpectedStatuses -join ', '), got HTTP $code" -ForegroundColor Red
    }

    return $body
}

Write-Host "`n--- 1. Enrollment Guardrails ---" -ForegroundColor Cyan

# Block draft course enrollment
Invoke-ApiTest -Name "Enroll in draft course (expect 400)" `
    -Method "POST" `
    -Uri "$BaseUrl/courses/$DraftCourseId/enroll" `
    -Headers $StudentHeaders `
    -ExpectedStatuses @(400) | Out-Null

# Block instructor self-enrollment on published course
Invoke-ApiTest -Name "Instructor self-enrollment (expect 400)" `
    -Method "POST" `
    -Uri "$BaseUrl/courses/$PublishedCourseId/enroll" `
    -Headers $InstructorHeaders `
    -ExpectedStatuses @(400) | Out-Null

# Valid student enrollment
Invoke-ApiTest -Name "Student enrolls in published course (expect 201)" `
    -Method "POST" `
    -Uri "$BaseUrl/courses/$PublishedCourseId/enroll" `
    -Headers $StudentHeaders `
    -ExpectedStatuses @(201) | Out-Null

# Block duplicate enrollment
Invoke-ApiTest -Name "Duplicate enrollment (expect 400)" `
    -Method "POST" `
    -Uri "$BaseUrl/courses/$PublishedCourseId/enroll" `
    -Headers $StudentHeaders `
    -ExpectedStatuses @(400) | Out-Null

Write-Host "`n--- 2. Progress & Dashboard Check ---" -ForegroundColor Cyan

# Mark lesson 1 complete
$p1 = Invoke-ApiTest -Name "Complete lesson 1 (expect 200)" `
    -Method "POST" `
    -Uri "$BaseUrl/lessons/$Lesson1Id/complete" `
    -Headers $StudentHeaders `
    -ExpectedStatuses @(200)

if ($p1) {
    Write-Host "   Progress after lesson 1: $($p1.progress.completionPercentage)% | status: $($p1.progress.status) | count: $($p1.progress.completedLessonsCount)/$($p1.progress.totalLessons)"
}

# Fetch student dashboard enrollments
$dash = Invoke-ApiTest -Name "GET /enrollments/my-courses (expect 200)" `
    -Method "GET" `
    -Uri "$BaseUrl/enrollments/my-courses" `
    -Headers $StudentHeaders `
    -ExpectedStatuses @(200)

if ($dash -and $dash.enrollments.Count -gt 0) {
    $item = $dash.enrollments[0]
    Write-Host "   Dashboard fields -> status: $($item.status) | completionPercentage: $($item.completionPercentage) | completedLessonsCount: $($item.completedLessonsCount) | totalLessons: $($item.totalLessons)"
    if ($null -eq $item.completionPercentage -or $null -eq $item.completedLessons -or $null -eq $item.status) {
        Write-Host "[WARN] One or more expected progress fields are missing on enrollment item" -ForegroundColor Yellow
    }
}

# Mark lesson 2 complete (assuming 2-lesson course -> 100% & completed)
$p2 = Invoke-ApiTest -Name "Complete lesson 2 (expect 200)" `
    -Method "POST" `
    -Uri "$BaseUrl/lessons/$Lesson2Id/complete" `
    -Headers $StudentHeaders `
    -ExpectedStatuses @(200)

if ($p2) {
    Write-Host "   Progress after lesson 2: $($p2.progress.completionPercentage)% | status: $($p2.progress.status) | completedAt: $($p2.progress.completedAt)"
}