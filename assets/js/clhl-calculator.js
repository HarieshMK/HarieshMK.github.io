document.addEventListener('DOMContentLoaded', () => {

    const superArea = document.getElementById('superArea');
    const pricePerSqft = document.getElementById('pricePerSqft');
    const basicCost = document.getElementById('basicCost');
    const loanAmountInput = document.getElementById('loanAmount');
    const customMonthsInput = document.getElementById('customMoroMonths');
    const customRadio = document.querySelector('input[name="moroType"][value="custom"]');
    const fromInput = document.getElementById('fillStartMonth');
    const toInput = document.getElementById('fillEndMonth');
    const amtInput = document.getElementById('fillEmiAmount');
    document.querySelectorAll('input[name="partPaymentStrategy"]').forEach(radio => {
        radio.addEventListener('change', () => {
            showLoadingOverlay("Recalculating schedule...");
            // Reset tracking states
            lockedFullEmi = 0;
            fullEmiLockedMonth = null;
            window.baselineLockedEmi = undefined;
            // Give the browser a microtask tick to render the loading screen
            setTimeout(() => {
                try {
                    if (typeof runCalculation === 'function') {
                        runCalculation();
                    }
                } finally {
                    hideLoadingOverlay();
                }
            }, 20);
        });
    });

    ['loanAmount', 'interestRate', 'tenureYears'].forEach(id => {
        const el = document.getElementById(id);
        if (el) {
            el.addEventListener('input', () => {
                window.baselineLockedEmi = null;
            });
        }
    });

    function showLoadingOverlay(message) {
        let overlay = document.getElementById('calc-loading-overlay');
        if (!overlay) {
            overlay = document.createElement('div');
            overlay.id = 'calc-loading-overlay';
            overlay.style.cssText = `
                position: fixed; top: 0; left: 0; width: 100%; height: 100%;
                background: rgba(0,0,0,0.3); display: flex; justify-content: center;
                align-items: center; z-index: 9999; color: #fff; font-family: sans-serif;
                font-size: 1rem; backdrop-filter: blur(2px);
            `;
            document.body.appendChild(overlay);
        }
        overlay.innerHTML = `<div style="background: #1e293b; padding: 12px 20px; border-radius: 6px; box-shadow: 0 4px 12px rgba(0,0,0,0.3);">${message}</div>`;
        overlay.style.display = 'flex';
    }

    function hideLoadingOverlay() {
        const overlay = document.getElementById('calc-loading-overlay');
        if (overlay) {
            overlay.style.display = 'none';
        }
    }
    // Global listener for date inputs to restrict year length to 4 digits
    document.addEventListener('input', (event) => {
        if (event.target && event.target.type === 'date') {
            const parts = event.target.value.split('-');
            if (parts[0] && parts[0].length > 4) {
                parts[0] = parts[0].slice(0, 4);
                event.target.value = parts.join('-');
            }
        }
    });

    function debounce(func, wait) {
        let timeout;
        return function (...args) {
            clearTimeout(timeout);
            timeout = setTimeout(() => func.apply(this, args), wait);
        };
    }

    [fromInput, toInput, amtInput].forEach(input => {
        if (input) {
            input.addEventListener('input', updateToolbarButtonStates);
        }
    });

    const gstRateInput = document.getElementById('gstRateInput');
    const resetGSTBtn = document.getElementById('resetGSTBtn');
    gstRateInput.addEventListener('change', () => {
        const enteredRate = Number(gstRateInput.value);
        const suggestedRate = getSuggestedGSTRate();

        if (
            gstRateInput.value.trim() === '' ||
            !Number.isFinite(enteredRate) ||
            enteredRate < 0 ||
            enteredRate > 100
        ) {
            gstRateInput.value = suggestedRate;
            gstRateInput.dataset.manual = 'false';
        } else {
            gstRateInput.dataset.manual =
                Math.abs(enteredRate - suggestedRate) < 0.000001 ?
                'false' :
                'true';
        }

        updateGSTOverrideUI();
        calculateTotalPropertyCost();
        runCalculation();
    });

    if (resetGSTBtn) {
        resetGSTBtn.addEventListener('click', () => {
            if (!gstRateInput) return;

            gstRateInput.dataset.manual = 'false';
            updateGSTRateAuto();
            calculateTotalPropertyCost();
            runCalculation();
        });
    }

    const carpetAreaInput = document.getElementById('carpetArea');

    if (carpetAreaInput) {
        carpetAreaInput.addEventListener('input', () => {
            resetGSTToAutomatic();

            calculateTotalPropertyCost();
            runCalculation();
        });
    }

    updateToolbarButtonStates();

    if (customMonthsInput && customRadio) {
        customMonthsInput.addEventListener('focus', () => {
            customRadio.checked = true;
            customRadio.dispatchEvent(new Event('change'));
        });

        customMonthsInput.addEventListener('input', () => {
            customRadio.checked = true;
        });
    }

    const resetBasicCostBtn = document.getElementById('resetBasicCostBtn');

    // Recalculate when area or rate changes, unless manually overridden.
    if (superArea && pricePerSqft) {
        [superArea, pricePerSqft].forEach(el => {
            el.addEventListener('input', updateBasicCost);
        });
    }

    // Detect manual Basic Cost entry.
    if (basicCost) {
        basicCost.addEventListener('input', () => {
            basicCost.dataset.manual = 'true';

            // Changing Basic Cost affects GST eligibility.
            resetGSTToAutomatic();

            updateBasicCostOverrideUI();
            calculateTotalPropertyCost();
            runCalculation();
        });
    }

    // Restore automatic calculation when requested.
    if (resetBasicCostBtn) {
        resetBasicCostBtn.addEventListener('click', () => {
            basicCost.dataset.manual = 'false';

            updateBasicCostOverrideUI();
            updateBasicCost();
        });
    }

    if (loanAmountInput) {
        loanAmountInput.addEventListener('input', () => {
            loanAmountInput.dataset.manual = 'true';
            runCalculation();
        });
    }

    const addChargeBtn = document.getElementById('addChargeBtn');
    const container = document.getElementById('extraChargesContainer');

    if (addChargeBtn && container) {
        addChargeBtn.addEventListener('click', () => {
            const newRow = createRow('', '', false);
            container.appendChild(newRow);

            updateExtraChargesSummary();

            newRow.querySelector('.extra-charge-expand-btn')?.click();
            newRow.querySelector('.charge-name')?.focus();

            calculateTotalPropertyCost();
            runCalculation();
        });
    }

    // --- HOOK RANGE TOOLBAR BUTTONS ---
    const applyRangeBtn = document.getElementById('applyRangeBtn');
    const copyAccruedRangeBtn = document.getElementById('copyAccruedRangeBtn');
    const clearRangeBtn = document.getElementById('clearRangeBtn');

    if (applyRangeBtn) {
        applyRangeBtn.addEventListener('click', handleApplyRange);
    }

    if (copyAccruedRangeBtn) {
        copyAccruedRangeBtn.addEventListener('click', handleCopyAccrued);
    }

    if (clearRangeBtn) {
        clearRangeBtn.addEventListener('click', handleClearRange);
    }
    const addBtn = document.getElementById('addRowBtn');
    const addMilestoneBtn = document.getElementById('addMilestoneBtn');
    document.querySelectorAll('input[name="moroType"]').forEach(radio => {
        radio.addEventListener('change', () => {
            handleMoratoriumUI();
            runCalculation();
        });
    });

    const allInputs = [
        'interestRate', 'tenureYears',
        'loanStartDate', 'emiStartDate', 'customMoroMonths'
    ];

    allInputs.forEach(id => {
        const el = document.getElementById(id);
        if (el) {
            el.addEventListener('input', debounce(runCalculation, 300));
        }
    });

    if (addBtn) addBtn.addEventListener('click', () => addRow());
    if (addMilestoneBtn) addMilestoneBtn.addEventListener('click', () => createMilestoneRow());

    // 1. Hook Undo Button Click
    const undoBtn = document.getElementById('undoBtn');
    if (undoBtn) {
        undoBtn.addEventListener('click', () => {
            if (undoStack.length === 0) return;

            const previousState = undoStack.pop();
            window.loadedPlannedEmis = {
                ...previousState
            };

            const rows = document.querySelectorAll('#loanPlanBody tr');
            rows.forEach((row, idx) => {
                const monthIdx = idx + 1;
                const inputEl = row.querySelector('.planned-emi-input');
                if (inputEl) {
                    inputEl.value = previousState[monthIdx] !== undefined ? previousState[monthIdx] : '';
                }
            });

            updateUndoButtonUI();
            runCalculation();
        });
    }

    // 2. Track individual manual inputs in the table for Undo
    const loanPlanBody = document.getElementById('loanPlanBody');
    if (loanPlanBody) {
        loanPlanBody.addEventListener('focusin', (e) => {
            if (e.target.matches('.planned-emi-input')) {
                saveStateToUndoStack();
            }
        });
        loanPlanBody.addEventListener('input', (e) => {
            if (e.target.matches('.planned-emi-input')) {
                if (!window.loadedPlannedEmis) window.loadedPlannedEmis = {};
                const row = e.target.closest('tr');
                const monthIdx = parseInt(row.dataset.month, 10);

                window.loadedPlannedEmis[monthIdx] = parseFloat(e.target.value) || 0;
                if (typeof runCalculation === 'function') {
                    runCalculation();
                }
            }
        });
    }

    if (typeof handleMoratoriumUI === 'function') handleMoratoriumUI();

    updateBasicCostOverrideUI();
    updateGSTOverrideUI();
    calculateTotalPropertyCost();

    if (typeof loadCalculatorDataFromSupabase === 'function') {
        loadCalculatorDataFromSupabase();
    }

    document.addEventListener('click', (e) => {
        if (!e.target.matches('.btn-dots')) {
            document.querySelectorAll('.action-menu').forEach(menu => {
                menu.style.display = 'none';
            });
        }
    });

    let hasUnsavedChanges = false;

    document.addEventListener('input', (e) => {
        if (e.target.matches('input, select')) {
            hasUnsavedChanges = true;
            const dot = document.getElementById('unsavedDot');
            if (dot) dot.style.display = 'block';
        }
    });

    const floatingSaveBtn = document.getElementById('floatingSaveBtn');
    if (floatingSaveBtn) {
        floatingSaveBtn.addEventListener('click', async () => {
            const activeSupabase = window.supabaseClient || window.supabase;
            if (!activeSupabase) {
                alert("Supabase client not found!");
                return;
            }

            const {
                data: {
                    user
                },
                error: userError
            } = await activeSupabase.auth.getUser();

            if (userError || !user) {
                alert("Oops, we don't know who you are, can you please sign in with your account so that we know where to put your numbers? 🏠✍️");
                return;
            }

            floatingSaveBtn.disabled = true;
            const originalText = floatingSaveBtn.innerText;
            floatingSaveBtn.innerText = "Saving...";

            try {
                if (typeof saveCalculatorDataToSupabase === 'function') {
                    await saveCalculatorDataToSupabase();
                }
                hasUnsavedChanges = false;
                const dot = document.getElementById('unsavedDot');
                if (dot) dot.style.display = 'none';
            } finally {
                floatingSaveBtn.disabled = false;
                floatingSaveBtn.innerText = originalText;
            }
        });
    }

    window.addEventListener('beforeunload', (e) => {
        if (hasUnsavedChanges) {
            e.preventDefault();
            e.returnValue = 'Hold on! You have typed in some brilliant numbers but haven’t saved them to your database yet. Do you want to leave and lose them?';
            return e.returnValue;
        }
    });
});
// Cleaned up updateGSTRateAuto function
function updateGSTRateAuto() {
    const gstInput = document.getElementById('gstRateInput');
    if (!gstInput) return;

    // Preserve user-entered GST rates.
    if (gstInput.dataset.manual === 'true') {
        updateGSTOverrideUI();
        return;
    }

    const carpetAreaSqFt =
        parseFloat(document.getElementById('carpetArea')?.value) || 0;

    const carpetAreaSqM = carpetAreaSqFt / 10.7639104167;

    const basicCost =
        parseFloat(document.getElementById('basicCost')?.value) || 0;

    const isMetro =
        document.getElementById('isMetroToggle')?.checked || false;

    const areaLimit = isMetro ? 60 : 90;
    const valueLimit = 4500000;

    const isAffordable =
        carpetAreaSqM > 0 &&
        carpetAreaSqM <= areaLimit &&
        basicCost > 0 &&
        basicCost <= valueLimit;

    gstInput.value = isAffordable ? 1 : 5;

    updateGSTOverrideUI();
}

function getSuggestedGSTRate() {
    const carpetAreaSqFt =
        parseFloat(document.getElementById('carpetArea')?.value) || 0;

    const carpetAreaSqM = carpetAreaSqFt / 10.7639104167;

    const basicCost =
        parseFloat(document.getElementById('basicCost')?.value) || 0;

    const isMetro =
        document.getElementById('isMetroToggle')?.checked || false;

    const areaLimit = isMetro ? 60 : 90;

    const isAffordable =
        carpetAreaSqM > 0 &&
        carpetAreaSqM <= areaLimit &&
        basicCost > 0 &&
        basicCost <= 4500000;

    return isAffordable ? 1 : 5;
}

function resetGSTToAutomatic() {
    const gstInput = document.getElementById('gstRateInput');
    if (!gstInput) return;

    gstInput.dataset.manual = 'false';

    updateGSTRateAuto();
    updateGSTOverrideUI();
}

// ---> STANDALONE GLOBAL FUNCTION <---
function updateDefaultGST() {
    const gstInput = document.getElementById('gstRateInput');

    if (!gstInput) return;

    // Metro selection takes priority over a manual GST override.
    gstInput.dataset.manual = 'false';

    // Recalculate using the updated Metro selection.
    updateGSTRateAuto();

    // Hide Custom Rate and Auto controls.
    updateGSTOverrideUI();

    // Refresh property cost and dependent calculations.
    calculateTotalPropertyCost();
    runCalculation();
}

function updateGSTOverrideUI() {
    const gstInput = document.getElementById('gstRateInput');
    const resetBtn = document.getElementById('resetGSTBtn');
    const badge = document.getElementById('gstManualBadge');

    if (!gstInput) return;

    const isManual = gstInput.dataset.manual === 'true';

    if (resetBtn) {
        resetBtn.style.display = isManual ? 'inline-flex' : 'none';
    }

    if (badge) {
        badge.style.display = isManual ? 'inline-flex' : 'none';
    }

    gstInput.title = isManual ?
        'Custom GST rate entered' :
        'Automatically suggested GST rate';
}

function auditLoanMath(scheduleData, initialLoanAmount, annualInterestRate) {
    let totalPrincipalPaidSum = 0;
    let hasAnomalies = false;

    console.group('%c🔍 DEEP-DIVE LOAN MATH AUDIT', 'background: #222; color: #bada55; font-size: 14px; padding: 4px;');
    console.log(`Target Initial Loan: ₹${initialLoanAmount}`);

    scheduleData.forEach((row, index) => {
        const monthNum = index + 1;
        const opening = row.openingBalance || 0;
        const interest = row.interest;
        const principal = row.principal;
        const partPayment = row.partPayment;
        const closing = row.closingBalance;

        totalPrincipalPaidSum += (principal + partPayment);
        if (opening <= 0 && interest > 0) {
            console.warn(`⚠️ Month ${monthNum}: Interest (₹${interest}) charged even though opening balance was ₹${opening}`);
            hasAnomalies = true;
        }
    });

    const finalClosingBalance = scheduleData[scheduleData.length - 1].closingBalance;
    console.log(`Sum of All Principal + Part Payments Paid: ₹${(totalPrincipalPaidSum)}`);
    console.log(`Difference from Initial Loan: ₹${(totalPrincipalPaidSum - initialLoanAmount)}`);

    if (Math.abs(totalPrincipalPaidSum - initialLoanAmount) > 50) {
        console.error(`❌ CRITICAL BUG FOUND: The total principal paid across the schedule does not match the loan amount! There is a mismatch of ₹${totalPrincipalPaidSum - initialLoanAmount}.`);
    } else {
        console.log(`✅ Principal Sum matches loan amount closely.`);
    }

    console.groupEnd();
}

function getAdditionalChargesTotals() {
    let baseTotal = 0;
    let gstTotal = 0;

    const propertyGstRate =
        parseFloat(document.getElementById('gstRateInput')?.value) || 0;

    document.querySelectorAll(
        '#extraChargesContainer .extra-charge-card'
    ).forEach(row => {
        const amount = Math.max(
            0,
            parseFloat(row.querySelector('.charge-amount')?.value) || 0
        );

        const treatment =
            row.querySelector('.extra-charge-gst-select')?.value || 'same';

        let rate = 0;

        if (treatment === 'same') {
            rate = propertyGstRate;
        } else if (treatment === 'custom') {
            rate = parseFloat(
                row.querySelector('.extra-charge-custom-gst')?.value
            ) || 0;
        }

        rate = Math.max(0, Math.min(100, rate));

        baseTotal += amount;
        gstTotal += amount * rate / 100;
    });

    return {
        baseTotal,
        gstTotal,
        grandTotal: baseTotal + gstTotal
    };
}

function getTotalPropertyCostValue() {
    updateGSTRateAuto();

    const basic =
        parseFloat(document.getElementById('basicCost')?.value) || 0;

    const gstRate =
        parseFloat(document.getElementById('gstRateInput')?.value) || 0;

    const propertyGstAmount = basic * gstRate / 100;

    const additionalCharges = getAdditionalChargesTotals();

    return basic + propertyGstAmount + additionalCharges.grandTotal;
}

function calculateTotalPropertyCost() {
    updateGSTRateAuto();

    const basic =
        parseFloat(document.getElementById('basicCost')?.value) || 0;

    const gstRate =
        parseFloat(document.getElementById('gstRateInput')?.value) || 0;

    const propertyGstAmount = basic * gstRate / 100;

    const additionalCharges = getAdditionalChargesTotals();

    const totalCost =
        basic +
        propertyGstAmount +
        additionalCharges.grandTotal;

    const gstDisplay = document.getElementById('gstAmountDisplay');
    const totalDisplay = document.getElementById('totalPropertyCost');

    if (gstDisplay) {
        gstDisplay.value =
            `₹ ${Math.round(propertyGstAmount).toLocaleString('en-IN')}`;
    }

    if (totalDisplay) {
        totalDisplay.value =
            `₹ ${Math.round(totalCost).toLocaleString('en-IN')}`;
    }
    refreshExtraChargeDisplays();

    return totalCost;
}

function updateBasicCost() {
    const superArea = document.getElementById('superArea');
    const pricePerSqft = document.getElementById('pricePerSqft');
    const basicCost = document.getElementById('basicCost');

    if (!superArea || !pricePerSqft || !basicCost) return;

    const previousBasicCost = parseFloat(basicCost.value) || 0;
    const isManual = basicCost.dataset.manual === 'true';

    if (!isManual) {
        const area = parseFloat(superArea.value) || 0;
        const rate = parseFloat(pricePerSqft.value) || 0;

        basicCost.value = Math.round(area * rate * 100) / 100;
    }

    const newBasicCost = parseFloat(basicCost.value) || 0;

    // Reset GST only when the effective Basic Cost changes.
    if (Math.abs(newBasicCost - previousBasicCost) > 0.001) {
        resetGSTToAutomatic();
    }

    updateBasicCostOverrideUI();
    calculateTotalPropertyCost();
    runCalculation();
}

function updateBasicCostOverrideUI() {
    const basicCost = document.getElementById('basicCost');
    const resetBtn = document.getElementById('resetBasicCostBtn');
    const manualBadge = document.getElementById('basicCostManualBadge');

    if (!basicCost || !resetBtn) return;

    const isManual = basicCost.dataset.manual === 'true';
    resetBtn.style.display = isManual ? 'inline-flex' : 'none';
    if (manualBadge) {
        manualBadge.style.display = isManual ? 'inline-flex' : 'none';
    }
    basicCost.title = isManual ?
        'Manual value: automatic calculation is disabled' :
        'Automatically calculated from area and price per sq.ft';
}

// --- CACHE STATE FOR REDUCE TENURE & CALCULATION ---
let undoStack = [];
const MAX_UNDO_STEPS = 50;
let lockedFullEmi = 0;
let fullEmiLockedMonth = null;

function saveStateToUndoStack() {
    const currentState = {};
    document.querySelectorAll('#loanPlanBody tr').forEach((row, idx) => {
        const monthIdx = idx + 1;
        const inputEl = row.querySelector('.planned-emi-input');
        if (inputEl) {
            currentState[monthIdx] = inputEl.value;
        }
    });

    undoStack.push(currentState);
    if (undoStack.length > MAX_UNDO_STEPS) {
        undoStack.shift();
    }
    updateUndoButtonUI();
}

function updateUndoButtonUI() {
    const undoBtnEl = document.getElementById('undoBtn');
    if (undoBtnEl) {
        const canUndo = undoStack.length > 0;
        undoBtnEl.disabled = !canUndo;
        undoBtnEl.style.opacity = canUndo ? '1' : '0.5';
        undoBtnEl.style.cursor = canUndo ? 'pointer' : 'not-allowed';
    }
}
// --- TOOLBAR RANGE-FILL LOGIC  ---
function handleApplyRange() {
    saveStateToUndoStack();

    const fromVal = parseInt(document.getElementById('fillStartMonth').value);
    const toVal = parseInt(document.getElementById('fillEndMonth').value);
    const amtVal = parseFloat(document.getElementById('fillEmiAmount').value);

    if (isNaN(fromVal) || isNaN(toVal) || isNaN(amtVal)) {
        alert("Please enter valid numbers for From Month, To Month, and Planned EMI.");
        return;
    }

    if (!window.loadedPlannedEmis) window.loadedPlannedEmis = {};
    const tenureYears = parseInt(document.getElementById('tenureYears')?.value) || 20;
    const maxMonths = tenureYears * 12;
    const startMonth = Math.max(1, fromVal);
    const targetEnd = Math.min(toVal, maxMonths);

    for (let m = startMonth; m <= targetEnd; m++) {
        window.loadedPlannedEmis[m] = amtVal;
    }

    if (typeof runCalculation === 'function') runCalculation();
}

function handleCopyAccrued() {
    saveStateToUndoStack();

    const fromVal = parseInt(document.getElementById('fillStartMonth').value);
    const toVal = parseInt(document.getElementById('fillEndMonth').value);

    if (!window.loadedPlannedEmis) window.loadedPlannedEmis = {};
    for (let m = fromVal; m <= toVal; m++) {
        delete window.loadedPlannedEmis[m];
    }

    if (typeof runCalculation === 'function') runCalculation();
}

function handleClearRange() {
    saveStateToUndoStack();
    const fromVal = parseInt(document.getElementById('fillStartMonth').value);
    const toVal = parseInt(document.getElementById('fillEndMonth').value);
    if (!window.loadedPlannedEmis) window.loadedPlannedEmis = {};
    for (let m = fromVal; m <= toVal; m++) {
        window.loadedPlannedEmis[m] = "";
    }
    if (typeof runCalculation === 'function') runCalculation();
}

function createRow(
    name = '',
    amount = '',
    isDefault = false,
    gstTreatment = 'same',
    customGstRate = '',
    isPartOfLoan = true
) {
    const row = document.createElement('div');
    row.className = 'extra-charge-card';

    row.innerHTML = `
        <!-- Seven-column compact row -->
        <div class="extra-charge-primary-row">

            <input type="text"
                class="charge-name"
                placeholder="Charge name"
                aria-label="Extra charge name">

            <input type="number"
                class="charge-amount"
                min="0"
                step="any"
                placeholder="Amount (₹)"
                aria-label="Extra charge amount">

            <button type="button"
                class="extra-charge-status-badge financing-badge"
                title="Click to edit financing"
                aria-label="Edit financing">
                🏦 Loan
            </button>

            <button type="button"
                class="extra-charge-status-badge gst-badge"
                title="Click to edit GST treatment"
                aria-label="Edit GST treatment">
                GST · Same
            </button>

            <span class="extra-charge-final-amount"
                title="Final amount including applicable GST">
                ₹ 0
            </span>

            <button type="button"
                class="extra-charge-expand-btn"
                aria-label="Expand charge details"
                aria-expanded="false"
                title="Show GST and financing details">
                <span class="extra-charge-chevron" aria-hidden="true">▼</span>
            </button>

            <button type="button"
                class="btn-delete"
                title="Delete charge"
                aria-label="Delete charge">
                <i class="fas fa-trash"></i>
            </button>
        </div>

        <!-- Expanded settings -->
        <div class="extra-charge-secondary-row" hidden>

            <div class="extra-charge-field">
                <label>GST Treatment</label>

                <select class="extra-charge-gst-select"
                    aria-label="GST treatment">
                    <option value="same">Same as Property</option>
                    <option value="none">No Additional GST</option>
                    <option value="custom">Custom Rate</option>
                </select>

                <input type="number"
                    class="extra-charge-custom-gst"
                    min="0"
                    max="100"
                    step="0.01"
                    placeholder="GST %"
                    aria-label="Custom GST percentage"
                    style="display:none;">
            </div>

            <div class="extra-charge-field">
                <span class="field-label">Financing</span>

                <label class="extra-charge-loan-option">
                    <input type="checkbox" class="charge-part-of-loan">
                    <span>Part of Loan</span>
                </label>
            </div>
        </div>
    `;

    const nameInput = row.querySelector('.charge-name');
    const amountInput = row.querySelector('.charge-amount');
    const gstSelect = row.querySelector('.extra-charge-gst-select');
    const customGstInput = row.querySelector('.extra-charge-custom-gst');
    const loanCheckbox = row.querySelector('.charge-part-of-loan');
    const finalAmountDisplay = row.querySelector('.extra-charge-final-amount');
    const financingBadge = row.querySelector('.financing-badge');
    const gstBadge = row.querySelector('.gst-badge');
    const expandBtn = row.querySelector('.extra-charge-expand-btn');
    const expandedSection = row.querySelector('.extra-charge-secondary-row');
    const deleteBtn = row.querySelector('.btn-delete');

    // Restore existing values
    nameInput.value = name;
    amountInput.value = amount;
    nameInput.title = nameInput.value;
    nameInput.addEventListener('input', () => {
        nameInput.title = nameInput.value;
    });

    gstSelect.value = gstTreatment;
    customGstInput.value = customGstRate;
    loanCheckbox.checked = isPartOfLoan;

    function setExpanded(expanded) {
        expandedSection.hidden = !expanded;
        row.classList.toggle('is-expanded', expanded);

        expandBtn.setAttribute('aria-expanded', String(expanded));
        expandBtn.setAttribute(
            'aria-label',
            expanded ? 'Collapse charge details' : 'Expand charge details'
        );

        expandBtn.title = expanded ?
            'Hide GST and financing details' :
            'Show GST and financing details';
    }

    function collapseOtherRows() {
        document.querySelectorAll(
            '#extraChargesContainer .extra-charge-card.is-expanded'
        ).forEach(otherRow => {
            if (otherRow !== row) {
                otherRow.querySelector('.extra-charge-expand-btn')?.click();
            }
        });
    }

    function toggleExpanded() {
        const shouldExpand = !row.classList.contains('is-expanded');

        if (shouldExpand) {
            collapseOtherRows();
        }

        setExpanded(shouldExpand);
    }

    expandBtn.addEventListener('click', toggleExpanded);

    // Clicking either badge opens its settings.
    financingBadge.addEventListener('click', () => {
        collapseOtherRows();
        setExpanded(true);
        loanCheckbox.focus();
    });

    gstBadge.addEventListener('click', () => {
        collapseOtherRows();
        setExpanded(true);
        gstSelect.focus();
    });

    function updateChargeUI() {
        const isCustom = gstSelect.value === 'custom';

        customGstInput.style.display = isCustom ? 'block' : 'none';

        const baseAmount = Math.max(
            0,
            parseFloat(amountInput.value) || 0
        );

        const propertyGstRate =
            parseFloat(document.getElementById('gstRateInput')?.value) || 0;

        let rate = 0;

        if (gstSelect.value === 'same') {
            rate = propertyGstRate;
        } else if (gstSelect.value === 'custom') {
            rate = Math.max(
                0,
                Math.min(100, parseFloat(customGstInput.value) || 0)
            );
        }

        const finalAmount = baseAmount * (1 + rate / 100);

        finalAmountDisplay.textContent =
            `₹ ${Math.round(finalAmount).toLocaleString('en-IN')}`;

        // Update financing badge.
        financingBadge.textContent =
            loanCheckbox.checked ? '🏦 Loan' : '💳 Self';

        // Update GST badge.
        if (gstSelect.value === 'same') {
            gstBadge.textContent = 'GST · Same';
        } else if (gstSelect.value === 'none') {
            gstBadge.textContent = 'GST · None';
        } else {
            gstBadge.textContent = `GST · ${rate}%`;
        }

        updateExtraChargesSummary();
    }

    // Recalculate after the user stops typing.
    let chargeUpdateTimer;

    function commitChargeChanges() {
        clearTimeout(chargeUpdateTimer);
        updateChargeUI();
        calculateTotalPropertyCost();
        runCalculation();
    }

    function scheduleChargeUpdate() {
        clearTimeout(chargeUpdateTimer);
        chargeUpdateTimer = setTimeout(commitChargeChanges, 600);
    }

    // Amount: wait until typing stops, or recalculate on leaving the field.
    amountInput.addEventListener('input', scheduleChargeUpdate);
    amountInput.addEventListener('blur', commitChargeChanges);

    // Custom GST: same delayed behaviour.
    customGstInput.addEventListener('input', scheduleChargeUpdate);
    customGstInput.addEventListener('blur', commitChargeChanges);

    // Dropdown and checkbox: recalculate immediately.
    gstSelect.addEventListener('change', commitChargeChanges);
    loanCheckbox.addEventListener('change', commitChargeChanges);

    deleteBtn.addEventListener('click', () => {
        row.remove();
        updateExtraChargesSummary();
        calculateTotalPropertyCost();
        runCalculation();
    });

    row.refreshChargeUI = updateChargeUI;

    setExpanded(false);
    updateChargeUI();

    return row;
}

function updateExtraChargesSummary() {
    let baseTotal = 0;
    let gstTotal = 0;

    document.querySelectorAll(
        '#extraChargesContainer .extra-charge-card'
    ).forEach(row => {
        const amount = Math.max(
            0,
            parseFloat(row.querySelector('.charge-amount')?.value) || 0
        );

        const treatment =
            row.querySelector('.extra-charge-gst-select')?.value;

        let rate = 0;

        if (treatment === 'same') {
            rate = parseFloat(
                document.getElementById('gstRateInput')?.value
            ) || 0;
        } else if (treatment === 'custom') {
            rate = parseFloat(
                row.querySelector('.extra-charge-custom-gst')?.value
            ) || 0;
        }

        rate = Math.max(0, Math.min(100, rate));

        baseTotal += amount;
        gstTotal += amount * rate / 100;
    });

    const grandTotal = baseTotal + gstTotal;

    const formatCurrency = value =>
        `₹ ${Math.round(value).toLocaleString('en-IN')}`;

    const baseDisplay = document.getElementById('extraChargesBaseTotal');
    const gstDisplay = document.getElementById('extraChargesGSTTotal');
    const grandDisplay = document.getElementById('extraChargesGrandTotal');

    if (baseDisplay) baseDisplay.textContent = formatCurrency(baseTotal);
    if (gstDisplay) gstDisplay.textContent = formatCurrency(gstTotal);
    if (grandDisplay) grandDisplay.textContent = formatCurrency(grandTotal);
}

function refreshExtraChargeDisplays() {
    document.querySelectorAll(
        '#extraChargesContainer .extra-charge-card'
    ).forEach(row => row.refreshChargeUI?.());

    updateExtraChargesSummary();
}

function getLoanEligiblePropertyCost() {
    updateGSTRateAuto();

    const basicCost =
        parseFloat(document.getElementById('basicCost')?.value) || 0;

    const propertyGstRate =
        parseFloat(document.getElementById('gstRateInput')?.value) || 0;

    const propertyGst = basicCost * propertyGstRate / 100;

    let financedChargesTotal = 0;

    document.querySelectorAll(
        '#extraChargesContainer .extra-charge-card'
    ).forEach(row => {

        const isPartOfLoan =
            row.querySelector('.charge-part-of-loan')?.checked ?? true;

        if (!isPartOfLoan) return;

        const amount = Math.max(
            0,
            parseFloat(row.querySelector('.charge-amount')?.value) || 0
        );

        const treatment =
            row.querySelector('.extra-charge-gst-select')?.value || 'same';

        let rate = 0;

        if (treatment === 'same') {
            rate = propertyGstRate;
        } else if (treatment === 'custom') {
            rate = parseFloat(
                row.querySelector('.extra-charge-custom-gst')?.value
            ) || 0;
        }

        rate = Math.max(0, Math.min(100, rate));

        financedChargesTotal += amount * (1 + rate / 100);
    });

    return basicCost + propertyGst + financedChargesTotal;
}

function createMilestoneRow(
    name = '',
    date = '',
    pct = '',
    loanAmt = '',
    isPartOfLoan = true,
    ownContribution = 0,
    isManual = false
) {
    const milestoneBody = document.getElementById('milestoneBody');
    if (!milestoneBody) return null;

    const row = document.createElement('tr');

    row.innerHTML = `
        <td>
            <input type="text" class="milestone-name" placeholder="e.g. Plinth">
        </td>

        <td>
            <input type="date" class="milestone-date">
        </td>

        <td>
            <input type="number" class="milestone-pct"
                min="0" max="100" step="any" placeholder="%">
        </td>

        <td>
            <input type="number" class="milestone-own-contribution"
                min="0" step="any" value="0" placeholder="₹">
        </td>

        <td>
    <div class="milestone-loan-controls">

        <input type="number"
            class="milestone-loan-amount"
            min="0"
            step="any"
            placeholder="₹">

        <span class="milestone-manual-badge"
            title="Manually changed. Click the reset arrow to restore automatic calculation."
            aria-label="Manually changed"
            style="display:none;">
        </span>

        <button type="button"
            class="milestone-auto-btn"
            title="Restore automatic milestone loan calculation"
            aria-label="Restore automatic milestone loan calculation"
            style="display:none;">
            ↻
        </button>

    </div>
</td>

        <td style="text-align:center;">
            <input type="checkbox" class="part-of-loan-check">
        </td>

        <td class="milestone-actions" style="overflow:visible;">
            <button type="button" class="btn-dots">⋮</button>

            <div class="action-menu" style="display:none;">
                <button type="button" class="btn-duplicate">Duplicate</button>
                <button type="button" class="btn-menu-delete">Delete</button>
            </div>
        </td>
    `;

    const nameInput = row.querySelector('.milestone-name');
    const dateInput = row.querySelector('.milestone-date');
    const pctInput = row.querySelector('.milestone-pct');
    const ownInput = row.querySelector('.milestone-own-contribution');
    const loanAmtInput = row.querySelector('.milestone-loan-amount');
    const checkInput = row.querySelector('.part-of-loan-check');

    const autoBtn = row.querySelector('.milestone-auto-btn');
    const manualBadge = row.querySelector('.milestone-manual-badge');

    const dotsBtn = row.querySelector('.btn-dots');
    const menu = row.querySelector('.action-menu');

    // Restore saved values.
    nameInput.value = name;
    dateInput.value = date;
    pctInput.value = pct;
    ownInput.value = ownContribution ?? 0;
    loanAmtInput.value = loanAmt;
    checkInput.checked = isPartOfLoan;

    loanAmtInput.dataset.manual = isManual ? 'true' : 'false';

    function updateManualUI() {
        const manual = loanAmtInput.dataset.manual === 'true';

        autoBtn.style.display = manual ? 'inline-flex' : 'none';
        manualBadge.style.display = manual ? 'inline-flex' : 'none';
    }

    function getMilestoneValue() {
        const percentage = Math.max(
            0,
            parseFloat(pctInput.value) || 0
        );

        return getLoanEligiblePropertyCost() * percentage / 100;
    }

    function updateMilestoneLoanAmount() {
        if (!checkInput.checked) {
            loanAmtInput.value = 0;
            loanAmtInput.disabled = true;
            updateManualUI();
            return;
        }

        loanAmtInput.disabled = false;

        // Preserve manually overridden amounts.
        if (loanAmtInput.dataset.manual === 'true') {
            updateManualUI();
            return;
        }

        const milestoneValue = getMilestoneValue();

        const contribution = Math.max(
            0,
            parseFloat(ownInput.value) || 0
        );

        const calculatedLoanAmount = Math.max(
            0,
            milestoneValue - contribution
        );

        loanAmtInput.value =
            Math.round(calculatedLoanAmount * 100) / 100;

        updateManualUI();
    }

    // Milestone percentage changes.
    pctInput.addEventListener('input', () => {
        updateMilestoneLoanAmount();
        runCalculation();
    });

    // Own Contribution changes.
    ownInput.addEventListener('input', () => {
        updateMilestoneLoanAmount();
        runCalculation();
    });

    // Financing checkbox changes.
    checkInput.addEventListener('change', () => {
        updateMilestoneLoanAmount();
        runCalculation();
    });

    // Manual loan amount override.
    loanAmtInput.addEventListener('input', () => {
        loanAmtInput.dataset.manual = 'true';
        updateManualUI();
        runCalculation();
    });

    // Restore automatic mode.
    autoBtn.addEventListener('click', () => {
        loanAmtInput.dataset.manual = 'false';
        updateMilestoneLoanAmount();
        runCalculation();
    });

    // Allow future refresh of automatic milestone amounts.
    row.refreshMilestoneAmount = updateMilestoneLoanAmount;

    // Existing action menu.
    dotsBtn.addEventListener('click', (e) => {
        e.stopPropagation();

        document.querySelectorAll('.action-menu').forEach(m => {
            if (m !== menu) m.style.display = 'none';
        });

        menu.style.display =
            menu.style.display === 'block' ? 'none' : 'block';
    });

    row.querySelector('.btn-menu-delete').addEventListener('click', () => {
        row.remove();
        runCalculation();
    });

    row.querySelector('.btn-duplicate').addEventListener('click', () => {
        createMilestoneRow(
            nameInput.value,
            dateInput.value,
            pctInput.value,
            loanAmtInput.value,
            checkInput.checked,
            ownInput.value,
            loanAmtInput.dataset.manual === 'true'
        );

        menu.style.display = 'none';
        runCalculation();
    });

    row.addEventListener('input', runCalculation);

    milestoneBody.appendChild(row);

    updateMilestoneLoanAmount();
    updateManualUI();

    return row;
}

// --- UPGRADED ACTUAL TRANSACTION LEDGER ENGINE ---
let isHistoryCollapsed = false;

function toggleHistoryCollapse() {
    isHistoryCollapsed = !isHistoryCollapsed;
    const rows = document.querySelectorAll('#transactionBody tr');
    const toggleBtn = document.getElementById('toggleHistoryBtn');

    if (rows.length <= 2) {
        alert("Not enough history to minimize yet!");
        isHistoryCollapsed = false;
        return;
    }

    rows.forEach((row, index) => {
        // Hide all rows except the last two (rows.length - 1 and rows.length - 2)
        if (index < rows.length - 2) {
            if (isHistoryCollapsed) {
                row.classList.add('row-minimized');
            } else {
                row.classList.remove('row-minimized');
            }
        } else {
            row.classList.remove('row-minimized');
        }
    });

    // Update button text and icon
    if (isHistoryCollapsed) {
        toggleBtn.innerHTML = "📖 Expand History";
        toggleBtn.classList.add('active');
    } else {
        toggleBtn.innerHTML = "📂 Minimize History";
        toggleBtn.classList.remove('active');
    }
}

function addRow(date = '', transType = 'EMI payment', interestRate = '', amount = '', skipCalculation = false) {
    const tableBody = document.getElementById('transactionBody');
    if (!tableBody) return;
    let finalRate = interestRate;
    if (finalRate === '' || finalRate === null || finalRate === undefined) {
        const existingRows = tableBody.querySelectorAll('tr');
        if (existingRows.length > 0) {
            const lastRow = existingRows[existingRows.length - 1];
            const lastRateInput = lastRow.querySelector('.trans-rate');
            if (lastRateInput) {
                finalRate = lastRateInput.value;
            }
        }
    }

    const row = document.createElement('tr');
    row.className = 'actual-ledger-row';

    if (isHistoryCollapsed) {
        const currentRows = tableBody.querySelectorAll('tr');
        if (currentRows.length > 0) {
            currentRows[currentRows.length - 1].classList.remove('row-minimized');
        }
    }

    row.innerHTML = `
        <td><input type="date" class="trans-date" value="${date}"></td>
        <td class="col-days">0</td>
        <td><input type="number" step="any" class="trans-rate" value="${finalRate}" placeholder="%"></td>
        <td class="col-accrued">₹0</td>
        <td>
            <select class="trans-type">
                <option value="EMI payment" ${transType === 'EMI payment' ? 'selected' : ''}>EMI payment</option>
                <option value="Bank Disbursement" ${transType === 'Bank Disbursement' ? 'selected' : ''}>Bank Disbursement</option>
                <option value="Charges" ${transType === 'Charges' ? 'selected' : ''}>Charges</option>
                <option value="Interest Deposit" ${transType === 'Interest Deposit' ? 'selected' : ''}>Interest Deposit</option>
                <option value="Rate Change" ${transType === 'Rate Change' ? 'selected' : ''}>Rate Change</option>
            </select>
        </td>
        <td><input type="number" step="any" class="trans-amount" value="${amount}" placeholder="₹"></td>
        <td class="col-interest-paid">₹0</td>
        <td class="col-principal-paid">₹0</td>
        <td class="col-closing-balance">₹0</td>
        <td style="text-align: center;"><button type="button" class="btn-delete"><i class="fas fa-trash"></i></button></td>
    `;

    tableBody.appendChild(row);
    row.querySelectorAll('input, select').forEach(el => {
        el.addEventListener('input', () => {
            runActualLedgerCalculation();
            runCalculation();
        });

        el.addEventListener('change', () => {
            runActualLedgerCalculation();
            runCalculation();
        });
    });

    const transTypeSelect = row.querySelector('.trans-type');
    const amountInputField = row.querySelector('.trans-amount');

    function updateLedgerRowUI() {
        if (transTypeSelect.value === 'Rate Change') {
            amountInputField.disabled = true;
            amountInputField.style.backgroundColor = '#e5e7eb';
            amountInputField.style.cursor = 'not-allowed';
            amountInputField.placeholder = 'Not Required';
            amountInputField.title = 'This row is only for Interest rate change';
        } else {
            amountInputField.disabled = false;
            amountInputField.style.backgroundColor = '';
            amountInputField.style.cursor = '';
            amountInputField.placeholder = '₹';
            amountInputField.removeAttribute('title');
        }
    }
    transTypeSelect.addEventListener('change', updateLedgerRowUI);
    // Initial load
    updateLedgerRowUI();

    row.querySelector('.btn-delete').addEventListener('click', () => {
        row.remove();
        reindexLedgerRows();
        runActualLedgerCalculation();
        runCalculation();
    });
    if (!skipCalculation) {
        runActualLedgerCalculation();
    }
}

function reindexLedgerRows() {
    const rows = document.querySelectorAll('#transactionBody tr');
    rows.forEach((row, index) => {
        const sNoEl = row.querySelector('.col-sno');
        if (sNoEl) sNoEl.innerText = index + 1;
    });
}

function runActualLedgerCalculation() {
    const rows = document.querySelectorAll('#transactionBody tr');
    if (rows.length === 0) return;

    let previousClosingBalance = 0;
    let previousDate = null;
    let totalPrincipalPaidSum = 0;
    let totalInterestPaidSum = 0;
    let totalExtraPaidSum = 0;
    let finalClosingBalance = 0;
    let latestInterestRate = 8.5;
    let lastValidDateStr = null;
    let accruedInterestSinceLastEMI = 0;

    rows.forEach((row, index) => {
        const dateInput = row.querySelector('.trans-date').value;
        const rateInput = parseFloat(row.querySelector('.trans-rate').value) || 0;
        const typeSelect = row.querySelector('.trans-type').value;
        const amountInput = row.querySelector('.trans-amount').value === '' ? 0 : parseFloat(row.querySelector('.trans-amount').value) || 0;
        const daysCell = row.querySelector('.col-days');
        const accruedCell = row.querySelector('.col-accrued');
        const interestPaidCell = row.querySelector('.col-interest-paid');
        const principalPaidCell = row.querySelector('.col-principal-paid');
        const closingCell = row.querySelector('.col-closing-balance');

        // Now it's safe to use them in guards
        if (!dateInput && amountInput === 0 && index > 0) {
            daysCell.innerText = '0';
            accruedCell.innerText = '-';
            interestPaidCell.innerText = '-';
            principalPaidCell.innerText = '-';
            closingCell.innerText = `₹${Math.round(previousClosingBalance).toLocaleString()}`;
            return;
        }

        let days = 0;
        let interestAccrued = 0;
        let interestPaid = 0;
        let principalPaid = 0;
        let closingBalance = previousClosingBalance;

        if (index === 0) {
            days = 0;
            interestAccrued = 0;
            interestPaid = 0;
            principalPaid = 0;
            closingBalance = amountInput;
        } else {
            if (dateInput && previousDate) {
                const currDateObj = new Date(dateInput);
                const prevDateObj = new Date(previousDate);
                const diffTime = currDateObj - prevDateObj;
                days = Math.max(0, Math.ceil(diffTime / (1000 * 60 * 60 * 24)));
                if (index === 1) days += 1;
            }
            interestAccrued = previousClosingBalance * (rateInput / 100) * (days / 365);
            accruedInterestSinceLastEMI += interestAccrued;

            if (typeSelect === 'EMI payment') {
                closingBalance = Math.max(0, previousClosingBalance - amountInput);
                interestPaid = Math.min(amountInput, accruedInterestSinceLastEMI);
                principalPaid = Math.max(0, amountInput - interestPaid);
                accruedInterestSinceLastEMI = Math.max(0, accruedInterestSinceLastEMI - interestPaid);
            } else if (typeSelect === 'Bank Disbursement' || typeSelect === 'Charges') {
                closingBalance = previousClosingBalance + amountInput;
            } else if (typeSelect === 'Interest Deposit') {
                closingBalance = previousClosingBalance + amountInput;
                accruedInterestSinceLastEMI = 0;
            } else if (typeSelect === 'Rate Change') {
                closingBalance = previousClosingBalance;
            }
        }
        if (typeSelect === 'EMI payment') {
            totalPrincipalPaidSum += principalPaid;
            totalInterestPaidSum += interestPaid;
        }
        if (rateInput > 0) latestInterestRate = rateInput;
        if (dateInput) {
            lastValidDateStr = dateInput;
            previousDate = dateInput;
        }

        daysCell.innerText = days;
        accruedCell.innerText = `₹${Math.round(interestAccrued).toLocaleString()}`;

        // Show values for EMI payment rows, use a clean dash (-) for others
        if (typeSelect === 'EMI payment') {
            interestPaidCell.innerText = `₹${Math.round(interestPaid).toLocaleString()}`;
            principalPaidCell.innerText = `₹${Math.round(principalPaid).toLocaleString()}`;
        } else {
            interestPaidCell.innerText = `-`;
            principalPaidCell.innerText = `-`;
        }

        closingCell.innerText = `₹${Math.round(closingBalance).toLocaleString()}`;

        previousClosingBalance = closingBalance;
        finalClosingBalance = closingBalance;
    });

    // --- UPDATE THE SUMMARY BAR DOM ELEMENTS ---
    const sumOutstandingEl = document.getElementById('actualSummaryOutstanding');
    const sumPrincipalEl = document.getElementById('actualSummaryPrincipal');
    const sumInterestEl = document.getElementById('actualSummaryInterest');
    const sumExtraEl = document.getElementById('actualSummaryExtra');
    const sumSavedEl = document.getElementById('actualSummarySaved');

    if (sumOutstandingEl) sumOutstandingEl.innerText = `₹ ${Math.round(finalClosingBalance).toLocaleString()}`;
    if (sumPrincipalEl) sumPrincipalEl.innerText = `₹ ${Math.round(totalPrincipalPaidSum).toLocaleString()}`;
    if (sumInterestEl) sumInterestEl.innerText = `₹ ${Math.round(totalInterestPaidSum).toLocaleString()}`;
    if (sumExtraEl) sumExtraEl.innerText = `₹ ${Math.round(totalExtraPaidSum).toLocaleString()}`;

    // Calculate Interest Saved
    let interestSaved = Math.max(0, (window.baselineInterestSum || 0) - totalInterestPaidSum);
    if (interestSaved < 1) interestSaved = 0;
    if (sumSavedEl) sumSavedEl.innerText = `₹ ${Math.round(interestSaved).toLocaleString()}`;
}

function runCalculation() {
    const loanPlanBody = document.getElementById('loanPlanBody');
    const sumPrincipalEl = document.getElementById('summaryTotalPrincipal');

    // --- 1. GATHER ALL INPUTS FOR VALIDATION ---
    let missingErrors = [];

    const interestRateVal = document.getElementById('interestRate')?.value;
    if (!interestRateVal || parseFloat(interestRateVal) <= 0) {
        missingErrors.push("• Enter a valid annual interest rate.");
    }

    const tenureYearsVal = document.getElementById('tenureYears')?.value;
    if (!tenureYearsVal || parseInt(tenureYearsVal) <= 0) {
        missingErrors.push("• Enter a valid loan tenure in years.");
    }

    const loanStartDateVal = document.getElementById('loanStartDate')?.value;
    if (!loanStartDateVal) {
        missingErrors.push("• Select a loan start date.");
    }

    const moroTypeChecked = document.querySelector('input[name="moroType"]:checked');
    if (!moroTypeChecked) {
        missingErrors.push("• Select or configure a Moratorium Period option.");
    } else if (moroTypeChecked.value === 'custom') {
        let customMoroMonthsVal = document.getElementById('customMoroMonths')?.value;
        if (customMoroMonthsVal === '' || parseInt(customMoroMonthsVal) < 0) {
            missingErrors.push("• Specify the custom moratorium duration in months.");
        }
    }

    // --- 2. VALIDATE PROJECT MILESTONES & 100% TOTAL MATCH ---
    const milestoneRows = document.querySelectorAll('#milestoneBody tr');
    if (milestoneRows.length === 0) {
        missingErrors.push("• Add at least one project milestone.");
    }

    let totalMilestonePct = 0;
    milestoneRows.forEach((row, index) => {
        const name = row.querySelector('.milestone-name')?.value.trim();
        const pct = parseFloat(row.querySelector('.milestone-pct')?.value) || 0;
        const date = row.querySelector('.milestone-date')?.value;
        const loanAmt = parseFloat(row.querySelector('.milestone-loan-amount')?.value) || 0;

        totalMilestonePct += pct;

        if (!name) {
            missingErrors.push(`• Milestone #${index + 1}: Name is missing.`);
        }
        if (pct <= 0) {
            missingErrors.push(`• Milestone #${index + 1} (${name || 'Unnamed'}): Percentage must be greater than 0%.`);
        }
        if (!date) {
            missingErrors.push(`• Milestone #${index + 1} (${name || 'Unnamed'}): Date is missing.`);
        }
        if (loanAmt < 0) {
            missingErrors.push(`• Milestone #${index + 1} (${name || 'Unnamed'}): Loan amount cannot be negative.`);
        }
    });

    if (milestoneRows.length > 0 && Math.abs(totalMilestonePct - 100) > 0.01) {
        missingErrors.push(`• Project milestone percentages total ${totalMilestonePct.toFixed(2)}%. They must equal exactly 100%.`);
    }

    // --- 3. HANDLE ERRORS / RENDER WARNING MESSAGE ---
    if (missingErrors.length > 0) {
        if (loanPlanBody) {
            loanPlanBody.innerHTML = `
                <tr>
                    <td colspan="8" style="text-align: left; padding: 25px; color: #ff6b6b; background: rgba(255, 107, 107, 0.05);">
                        <strong style="font-size: 1.05rem; display: block; margin-bottom: 10px;">⚠️ Amortization Table Locked: Complete the following requirements:</strong>
                        <div style="line-height: 1.6; font-size: 0.95rem;">
                            ${missingErrors.join('<br>')}
                        </div>
                    </td>
                </tr>
            `;
        }
        return;
    }

    let cumulativePct = 0;
    let cumulativeLoanAmt = 0;
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    let loanStartDateVal2 = document.getElementById('loanStartDate')?.value;
    const loanStartDateObj = loanStartDateVal2 ? new Date(loanStartDateVal2) : new Date();
    loanStartDateObj.setHours(0, 0, 0, 0);

    const emiStartDateVal = document.getElementById('emiStartDate')?.value;
    const emiDueDay = emiStartDateVal ? new Date(emiStartDateVal).getDate() : 1;
    const loanStartDateStr = loanStartDateVal2;

    // Helper function to map any milestone date to its exact loan month index based on EMI due day
    function getMilestoneMonthIndex(milestoneDateStr, loanStartDateStr, emiDueDay) {
        if (!milestoneDateStr || !loanStartDateStr) return 1;
        const mDate = new Date(milestoneDateStr);
        const lStart = new Date(loanStartDateStr);

        let yearDiff = mDate.getFullYear() - lStart.getFullYear();
        let monthDiff = mDate.getMonth() - lStart.getMonth();
        let baseMonthIndex = (yearDiff * 12) + monthDiff + 1;

        if (baseMonthIndex < 1) return 1;

        if (mDate.getDate() > emiDueDay) {
            baseMonthIndex += 1;
        }

        return baseMonthIndex;
    }

    const milestones = Array.from(milestoneRows).map(row => {
        const dateVal = row.querySelector('.milestone-date')?.value || '';
        return {
            name: row.querySelector('.milestone-name')?.value || '',
            date: dateVal,
            pct: parseFloat(row.querySelector('.milestone-pct')?.value) || 0,
            loanAmount: parseFloat(row.querySelector('.milestone-loan-amount')?.value) || 0,
            isPartOfLoan: row.querySelector('.part-of-loan-check')?.checked ?? true
        };
    }).filter(m => m.date !== '');
    milestones.forEach(m => {
        if (!m.date) return;
        const milestoneDate = new Date(m.date);
        milestoneDate.setHours(0, 0, 0, 0);
        if (milestoneDate <= today) {
            cumulativePct += m.pct;
            if (m.isPartOfLoan) {
                cumulativeLoanAmt += m.loanAmount;
            }
        }
    });

    const totalPctEl = document.getElementById('totalMilestonePct');
    const totalLoanEl = document.getElementById('totalMilestoneLoan');
    if (totalPctEl) totalPctEl.innerText = `${cumulativePct}%`;
    if (totalLoanEl) totalLoanEl.innerText = `₹${Math.round(cumulativeLoanAmt).toLocaleString()}`;

    const moroTypeChecked2 = document.querySelector('input[name="moroType"]:checked');
    const customMoroMonthsVal = document.getElementById('customMoroMonths')?.value;

    let moratoriumMonths = 18;
    if (moroTypeChecked2) {
        if (moroTypeChecked2.value === 'custom') {
            moratoriumMonths = parseInt(customMoroMonthsVal) || 0;
        } else if (moroTypeChecked2.value === 'milestone') {
            if (milestones.length > 0 && loanStartDateVal2) {
                const sortedMilestones = [...milestones].sort((a, b) => new Date(a.date) - new Date(b.date));
                const lastMDate = new Date(sortedMilestones[sortedMilestones.length - 1].date);
                const startD = new Date(loanStartDateVal2);
                const diffTime = lastMDate - startD;
                const diffMonths = Math.ceil(diffTime / (1000 * 60 * 60 * 24 * 30.44));
                moratoriumMonths = Math.max(0, diffMonths);
            } else {
                moratoriumMonths = 0;
            }
        } else {
            moratoriumMonths = parseInt(moroTypeChecked2.value) || 18;
        }
    }

    const interestEl = document.getElementById('interestRate');
    const defaultAnnualRate = interestEl ? parseFloat(interestEl.value) || 0 : 0;

    function getInterestRateForMonth(monthIdx) {
        let effectiveRate = defaultAnnualRate;
        const loanStartDate = document.getElementById('loanStartDate')?.value;
        if (!loanStartDate) {
            return effectiveRate;
        }
        const loanStart = new Date(loanStartDate);
        document.querySelectorAll('#transactionBody tr').forEach(row => {
            const transType = row.querySelector('.trans-type')?.value;
            if (transType !== 'Rate Change') {
                return;
            }
            const rate = parseFloat(row.querySelector('.trans-rate')?.value);
            const dateStr = row.querySelector('.trans-date')?.value;
            if (!dateStr || isNaN(rate)) {
                return;
            }
            const changeDate = new Date(dateStr);
            let changeMonthIndex = (changeDate.getFullYear() - loanStart.getFullYear()) * 12 + (changeDate.getMonth() - loanStart.getMonth()) + 1;
            const changeDay = changeDate.getDate();
            if (changeDay > emiDueDay) {
                changeMonthIndex++;
            }
            if (monthIdx >= changeMonthIndex) {
                effectiveRate = rate;
            }
        });
        return effectiveRate;
    }
    const tenureYears = parseInt(document.getElementById('tenureYears')?.value) || 20;
    const totalMonths = tenureYears * 12;

    if (!loanPlanBody) return;
    const existingRows = loanPlanBody.querySelectorAll('tr');
    let isTableBuilt = existingRows.length === totalMonths;

    if (document.activeElement && document.activeElement.classList.contains('planned-emi-input')) {
        isTableBuilt = true;
    }

    if (!isTableBuilt) {
        loanPlanBody.innerHTML = '';
    }

    let openingBalance = 0;
    let cumulativeUnpaidInterest = 0;
    let totalOriginalPrincipalPaid = 0;
    let totalCapitalizedInterestPaid = 0;
    window.baselineLockedEmi = undefined;
    window.currentReducedEmi = undefined;
    let runningStdPrincipal = 0;
    window.baselineCumulativePrincipal = {};
    window.baselineMonthlyEmi = {};
    window.baselineClosingBalance = {};
    window.shadowSchedule = {};

    function getMilestoneDisbursementForMonthIndex(targetMonthIdx) {
        let addedAmt = 0;
        const isCustomMoro = moroTypeChecked2?.value === 'custom';

        milestones.forEach(m => {
            if (m.date && m.isPartOfLoan) {
                const mIdx = getMilestoneMonthIndex(m.date, loanStartDateStr, emiDueDay);
                if (isCustomMoro) {
                    if (mIdx <= moratoriumMonths) {
                        if (mIdx === targetMonthIdx) {
                            addedAmt += m.loanAmount;
                        }
                    } else {
                        if (targetMonthIdx === moratoriumMonths + 1) {
                            addedAmt += m.loanAmount;
                        }
                    }
                } else {
                    if (mIdx === targetMonthIdx) {
                        addedAmt += m.loanAmount;
                    }
                }
            }
        });
        return addedAmt;
    }

    let currentMonthDate = loanStartDateVal ? new Date(loanStartDateVal) : new Date();
    currentMonthDate.setDate(1);
    let totalPrincipalPaidSum = 0;
    let totalInterestPaidSum = 0;
    let totalExtraPaidSum = 0;
    window.baselineInterestSum = 0;
    let stdOpeningBalance = 0;
    let loanClosureMonthIndex = null;
    let previousClosingBalance = 0;
    for (let monthIdx = 1; monthIdx <= totalMonths; monthIdx++) {
        const annualRate = getInterestRateForMonth(monthIdx);
        const monthlyRate = annualRate / 12 / 100;
        const monthName = currentMonthDate.toLocaleString('en-US', {
            month: 'short'
        });
        const yearShort = currentMonthDate.toLocaleString('en-US', {
            year: '2-digit'
        });
        const formattedDate = `${monthName} '${yearShort}`;
        const displayLabel = `${monthIdx} (${formattedDate})`;
        const milestoneDisbursement = getMilestoneDisbursementForMonthIndex(monthIdx);
        if (monthIdx === 1) {
            openingBalance = milestoneDisbursement;
        } else {
            openingBalance = previousClosingBalance + milestoneDisbursement;
        }
        let row;
        if (isTableBuilt) {
            row = loanPlanBody.querySelector(`tr[data-month="${monthIdx}"]`);
        }

        if (!row) {
            row = document.createElement('tr');
            row.dataset.month = monthIdx;
            row.innerHTML = `
                <td class="col-left">${displayLabel}</td>
                <td class="col-right"></td>
                <td class="col-right"></td>
                <td class="col-right">
                    <input type="number" step="any" class="planned-emi-input" placeholder="₹">
                </td>
                <td class="col-right interest-cell">₹0</td>
                <td class="col-right principal-paid-cell">₹0</td>
                <td class="col-right part-payment-cell">₹0</td>
                <td class="col-right closing-balance-cell">₹0</td>
            `;
            loanPlanBody.appendChild(row);

            const inputEl = row.querySelector('.planned-emi-input');
            inputEl.addEventListener('input', () => {
                if (!window.loadedPlannedEmis) window.loadedPlannedEmis = {};
                window.loadedPlannedEmis[monthIdx] = parseFloat(inputEl.value) || 0;
                runCalculation();
            });
        }

        let accruedInterest = 0;
        let principalPaid = 0;
        let partPaymentColVal = 0;
        let capitalizedShortfall = 0;
        let standardEmiForMonth = 0;
        let isPreEmi = monthIdx <= moratoriumMonths;
        const inputEl = row.querySelector('.planned-emi-input');

        accruedInterest = Math.round((openingBalance * monthlyRate) * 100) / 100;
        let remainingTenureMonths = totalMonths - monthIdx + 1;

        if (isPreEmi) {
            standardEmiForMonth = accruedInterest;
            lockedFullEmi = 0;
            fullEmiLockedMonth = null;
        } else {
            const reductionStrategy = document.querySelector('input[name="partPaymentStrategy"]:checked')?.value || 'tenure';

            if (isPreEmi) {
                standardEmiForMonth = accruedInterest;
            } else {
                if (reductionStrategy === 'emi') {
                    // Under Reduce EMI, recalculate fresh based on current opening balance and remaining months
                    if (monthlyRate > 0 && remainingTenureMonths > 0) {
                        standardEmiForMonth = (openingBalance * monthlyRate * Math.pow(1 + monthlyRate, remainingTenureMonths)) / (Math.pow(1 + monthlyRate, remainingTenureMonths) - 1);
                    } else {
                        standardEmiForMonth = openingBalance / Math.max(1, remainingTenureMonths);
                    }
                } else {
                    // Under Reduce Tenure, lock the EMI at the point of full EMI start (or post-moratorium start)
                    if (lockedFullEmi === 0 || fullEmiLockedMonth === null) {
                        if (monthlyRate > 0 && remainingTenureMonths > 0) {
                            lockedFullEmi = (openingBalance * monthlyRate * Math.pow(1 + monthlyRate, remainingTenureMonths)) / (Math.pow(1 + monthlyRate, remainingTenureMonths) - 1);
                        } else {
                            lockedFullEmi = openingBalance / Math.max(1, remainingTenureMonths);
                        }
                        fullEmiLockedMonth = monthIdx;
                    }
                    standardEmiForMonth = lockedFullEmi;
                }
            }
        }
        let stdDisbursement = milestoneDisbursement;
        if (monthIdx === 1) {
            stdOpeningBalance = stdDisbursement;
        } else {
            stdOpeningBalance = stdOpeningBalance + stdDisbursement;
        }

        let stdAccruedInterest = stdOpeningBalance * monthlyRate;
        let stdRemainingTenure = totalMonths - monthIdx + 1;

        if (!isPreEmi && window.baselineLockedEmi === undefined) {
            if (monthlyRate > 0 && stdRemainingTenure > 0) {
                window.baselineLockedEmi = (stdOpeningBalance * monthlyRate * Math.pow(1 + monthlyRate, stdRemainingTenure)) / (Math.pow(1 + monthlyRate, stdRemainingTenure) - 1);
            } else {
                window.baselineLockedEmi = stdOpeningBalance / Math.max(1, stdRemainingTenure);
            }
        }
        let stdStandardEmi = isPreEmi ? stdAccruedInterest : (window.baselineLockedEmi || stdAccruedInterest);
        let stdPrincipalPaid = Math.max(0, stdStandardEmi - stdAccruedInterest);
        window.baselineInterestSum += stdAccruedInterest;
        const shadowOpeningBalance = stdOpeningBalance;
        stdOpeningBalance = Math.max(0, stdOpeningBalance - stdPrincipalPaid);
        runningStdPrincipal += stdPrincipalPaid;
        window.baselineCumulativePrincipal[monthIdx] = runningStdPrincipal;
        window.baselineMonthlyEmi[monthIdx] = stdStandardEmi;
        window.baselineClosingBalance[monthIdx] = stdOpeningBalance;
        if (!window.shadowSchedule) {
            window.shadowSchedule = {};
        }
        window.shadowSchedule[monthIdx] = {
            monthIdx,
            openingBalance: shadowOpeningBalance,
            rate: annualRate,
            emi: stdStandardEmi,
            interest: stdAccruedInterest,
            principal: stdPrincipalPaid,
            disbursement: stdDisbursement,
            closingBalance: stdOpeningBalance,
            isPreEmi
        };

        let userPlannedEmiVal;
        if (window.forceDefaultEmis) {
            userPlannedEmiVal = standardEmiForMonth;
        } else if (window.loadedPlannedEmis && window.loadedPlannedEmis[monthIdx] !== undefined) {
            const rawVal = window.loadedPlannedEmis[monthIdx];
            userPlannedEmiVal = (rawVal === "" ? "" : rawVal);
        } else {
            userPlannedEmiVal = standardEmiForMonth;
        }

        row.children[0].innerText = displayLabel;
        row.children[1].innerText = `₹${Math.round(openingBalance).toLocaleString()}`;
        row.children[2].innerHTML = `₹${Math.round(standardEmiForMonth).toLocaleString()} <span style="font-size:0.75rem; color:var(--text-secondary);"> (${isPreEmi ? 'Pre-EMI' : 'Full EMI'} | ${annualRate.toFixed(2)}%) </span>`;

        if (document.activeElement !== inputEl) {
            if (userPlannedEmiVal === "" || isNaN(userPlannedEmiVal)) {
                inputEl.value = "";
            } else {
                inputEl.value = Math.round(userPlannedEmiVal * 100) / 100;
            }
        }
        let effectivePlannedEmi = (inputEl.value === '') ? 0 : (userPlannedEmiVal !== undefined && userPlannedEmiVal !== "" ? userPlannedEmiVal : (parseFloat(inputEl.value) || 0));

        if (isPreEmi) {
            principalPaid = 0;
            if (effectivePlannedEmi >= accruedInterest) {
                partPaymentColVal = effectivePlannedEmi - accruedInterest;
            } else {
                const shortfall = accruedInterest - effectivePlannedEmi;
                capitalizedShortfall = shortfall;
                cumulativeUnpaidInterest += shortfall;
                partPaymentColVal = 0;
            }
        } else {
            const interestComponent = accruedInterest;
            if (effectivePlannedEmi < interestComponent) {
                const shortfall = interestComponent - effectivePlannedEmi;
                capitalizedShortfall = shortfall;
                cumulativeUnpaidInterest += shortfall;
                principalPaid = 0;
                partPaymentColVal = 0;
            } else if (effectivePlannedEmi >= standardEmiForMonth) {
                principalPaid = standardEmiForMonth - interestComponent;
                partPaymentColVal = effectivePlannedEmi - standardEmiForMonth;
            } else {
                principalPaid = effectivePlannedEmi - interestComponent;
                partPaymentColVal = 0;
            }
        }
        const isShortfall = effectivePlannedEmi < accruedInterest && inputEl.value !== '';
        inputEl.classList.toggle('shortfall-highlight', isShortfall);
        let totalPrincipalReduction = principalPaid + partPaymentColVal;
        if (totalPrincipalReduction > openingBalance) {
            let excess = totalPrincipalReduction - openingBalance;
            if (partPaymentColVal >= excess) {
                partPaymentColVal -= excess;
            } else {
                excess -= partPaymentColVal;
                partPaymentColVal = 0;
                principalPaid = Math.max(0, principalPaid - excess);
            }
            totalPrincipalReduction = openingBalance;
        }
        let closingBalance = openingBalance - totalPrincipalReduction + capitalizedShortfall;
        closingBalance = Math.round(closingBalance * 100) / 100;
        if (Math.abs(closingBalance) < 0.01) closingBalance = 0;

        if (closingBalance <= 0) {
            if (loanClosureMonthIndex === null) {
                loanClosureMonthIndex = monthIdx;
            }
            closingBalance = 0;
        }

        let baseLoanReduction = totalPrincipalReduction;
        let paidCapitalizedInterest = 0;

        if (cumulativeUnpaidInterest > 0 && totalPrincipalReduction > 0) {
            paidCapitalizedInterest = Math.min(cumulativeUnpaidInterest, totalPrincipalReduction);
            baseLoanReduction = totalPrincipalReduction - paidCapitalizedInterest;
            cumulativeUnpaidInterest -= paidCapitalizedInterest;
        }

        totalOriginalPrincipalPaid += baseLoanReduction;
        totalCapitalizedInterestPaid += paidCapitalizedInterest;
        totalPrincipalPaidSum += totalPrincipalReduction;

        totalInterestPaidSum += accruedInterest;
        totalExtraPaidSum += partPaymentColVal;
        row.children[5].innerText = `₹${Math.round(principalPaid).toLocaleString()}`;
        row.children[6].innerText = `₹${Math.round(partPaymentColVal).toLocaleString()}`;
        row.children[4].innerText = `₹${Math.round(accruedInterest).toLocaleString()}`;
        row.children[7].innerText = `₹${Math.round(closingBalance).toLocaleString()}`;

        currentMonthDate.setMonth(currentMonthDate.getMonth() + 1);
        openingBalance = Math.max(0, closingBalance);
        previousClosingBalance = closingBalance;
    }

    const rowsArray = Array.from(loanPlanBody.querySelectorAll('tr')).map(r => ({
        openingBalance: parseFloat(r.children[1]?.innerText.replace(/[₹,]/g, '')) || 0,
        interest: parseFloat(r.querySelector('.interest-cell')?.innerText.replace(/[₹,]/g, '')) || 0,
        principal: parseFloat(r.querySelector('.principal-paid-cell')?.innerText.replace(/[₹,]/g, '')) || 0,
        partPayment: parseFloat(r.querySelector('.part-payment-cell')?.innerText.replace(/[₹,]/g, '')) || 0,
        closingBalance: parseFloat(r.querySelector('.closing-balance-cell')?.innerText.replace(/[₹,]/g, '')) || 0
    }));

    const totalLoanAmount =
        milestones
        .filter(m => m.isPartOfLoan)
        .reduce((sum, m) => sum + (m.loanAmount || 0), 0);
    const loaderEl = document.getElementById('appLoader');
    const isLoaderHidden = !loaderEl || loaderEl.style.display === 'none';
    /*if (rowsArray.length > 0 && totalLoanAmount > 0 && isLoaderHidden && typeof auditLoanMath === 'function') {
        auditLoanMath(rowsArray, totalLoanAmount, defaultAnnualRate);
    }*/
    // --- UPDATE SUMMARY FOOTER BAR DOM ELEMENTS ---
    const sumInterestEl = document.getElementById('summaryTotalInterest');
    const sumExtraEl = document.getElementById('summaryExtraPaid');
    const sumSavedEl = document.getElementById('summaryInterestSaved');
    const sumCloseDateEl = document.getElementById('summaryCloseDate');

    if (sumPrincipalEl) sumPrincipalEl.innerText = `₹ ${Math.round(totalOriginalPrincipalPaid).toLocaleString()}`;
    if (sumInterestEl) sumInterestEl.innerText = `₹ ${Math.round(totalInterestPaidSum).toLocaleString()}`;
    if (sumExtraEl) sumExtraEl.innerText = `₹ ${Math.round(totalExtraPaidSum).toLocaleString()}`;

    let interestSaved = Math.max(0, window.baselineInterestSum - totalInterestPaidSum);
    if (interestSaved < 1) interestSaved = 0;
    if (sumSavedEl) sumSavedEl.innerText = `₹ ${Math.round(interestSaved).toLocaleString()}`;

    if (loanClosureMonthIndex !== null) {
        if (loanStartDateVal) {
            let closureDate = new Date(loanStartDateVal);
            closureDate.setDate(1);
            closureDate.setMonth(closureDate.getMonth() + (loanClosureMonthIndex - 1));
            const cMonth = closureDate.toLocaleString('en-US', {
                month: 'short'
            });
            const cYear = closureDate.getFullYear();
            if (sumCloseDateEl) sumCloseDateEl.innerText = `${cMonth} ${cYear} 🎉`;
        } else {
            if (sumCloseDateEl) sumCloseDateEl.innerText = `Month ${loanClosureMonthIndex}`;
        }
    } else {
        if (loanStartDateVal && totalMonths > 0) {
            let finalDate = new Date(loanStartDateVal);
            finalDate.setDate(1);
            finalDate.setMonth(finalDate.getMonth() + (totalMonths - 1));
            const fMonth = finalDate.toLocaleString('en-US', {
                month: 'short'
            });
            const fYear = finalDate.getFullYear();
            if (sumCloseDateEl) sumCloseDateEl.innerText = `${fMonth} ${fYear} (Full Tenure)`;
        } else {
            if (sumCloseDateEl) sumCloseDateEl.innerText = `--`;
        }
    }
}

// --- TOOLBAR RANGE-FILL LOGIC ---

function updateToolbarButtonStates() {
    const fromInput = document.getElementById('fillStartMonth');
    const toInput = document.getElementById('fillEndMonth');
    const amtInput = document.getElementById('fillEmiAmount');

    const applyBtn = document.getElementById('applyRangeBtn');
    const copyBtn = document.getElementById('copyAccruedRangeBtn');
    const clearBtn = document.getElementById('clearRangeBtn');

    if (!fromInput || !toInput) return;

    const fromVal = parseInt(fromInput.value);
    const toVal = parseInt(toInput.value);
    const amtVal = parseFloat(amtInput?.value);

    // Validate range: integers, from > 0, and to >= from
    const isRangeValid = !isNaN(fromVal) && !isNaN(toVal) && fromVal > 0 && toVal >= fromVal;
    const isAmtValid = !isNaN(amtVal) && amtVal >= 0;

    // 5. Enablement rules:
    // Copy Accrued and Clear Range require valid 'From' and 'To' months
    if (copyBtn) copyBtn.disabled = !isRangeValid;
    if (clearBtn) clearBtn.disabled = !isRangeValid;

    // Apply to Range requires valid 'From', 'To', and an amount
    if (applyBtn) {
        applyBtn.disabled = !(isRangeValid && isAmtValid);
    }
}

function handleMoratoriumUI() {
    const moroTypeRadio = document.querySelector('input[name="moroType"]:checked');
    if (!moroTypeRadio) return;

    const isCustom = moroTypeRadio.value === 'custom';
    const customInput = document.getElementById('customMoroMonths');
    if (customInput) {
        customInput.disabled = !isCustom;
        if (isCustom) {
            customInput.focus();
        }
    }
}
async function saveCalculatorDataToSupabase() {
    const activeSupabase = window.supabaseClient || window.supabase;
    if (!activeSupabase) {
        alert("Supabase client not found!");
        return;
    }

    const {
        data: {
            user
        },
        error: userError
    } = await activeSupabase.auth.getUser();

    if (userError || !user) {
        alert("Please sign in first so we know where to save your data! 🏠✍️");
        return;
    }
    const ledgerRows = document.querySelectorAll('#transactionBody tr');
    for (const row of ledgerRows) {
        const transType = row.querySelector('.trans-type')?.value;
        const rate = row.querySelector('.trans-rate')?.value;
        if (transType === 'Rate Change' && (rate === '' || isNaN(parseFloat(rate)) || parseFloat(rate) <= 0)) {
            alert('One or more Rate Change rows do not have an Interest Rate entered. Please enter a valid rate before saving.');
            return;
        }
    }
    const profilePayload = {
        user_id: user.id,
        profile_name: 'My Property Loan',
        property_price_method: document.getElementById('basicCost')?.dataset.manual === 'true' ? 'manual' : 'auto',
        basic_cost: parseFloat(document.getElementById('basicCost')?.value) || null,
        super_area: parseFloat(document.getElementById('superArea')?.value) || null,
        carpet_area: parseFloat(document.getElementById('carpetArea')?.value) || null,
        price_per_sqft: parseFloat(document.getElementById('pricePerSqft')?.value) || null,
        loan_amount: parseFloat(document.getElementById('loanAmount')?.value) || null,
        interest_rate: parseFloat(document.getElementById('interestRate')?.value) || null,
        tenure_years: parseInt(document.getElementById('tenureYears')?.value) || null,
        loan_start_date: document.getElementById('loanStartDate')?.value || null,
        emi_start_date: document.getElementById('emiStartDate')?.value || null,
        moro_type: document.querySelector('input[name="moroType"]:checked')?.value || '18',
        custom_moro_months: parseInt(document.getElementById('customMoroMonths')?.value) || null,
        gst_rate: parseFloat(document.getElementById('gstRateInput')?.value) || 0,
        gst_manual_override: document.getElementById('gstRateInput')?.dataset.manual === 'true',
        is_metro: document.getElementById('isMetroToggle')?.checked || false,
        reduction_type: document.querySelector('input[name="partPaymentStrategy"]:checked')?.value || 'tenure',
        updated_at: new Date().toISOString()
    };

    let {
        data: existingProfiles
    } = await activeSupabase
        .from('clhl_profiles')
        .select('id')
        .eq('user_id', user.id)
        .limit(1);

    let profileId;

    if (existingProfiles && existingProfiles.length > 0) {
        profileId = existingProfiles[0].id;

        const {
            error: updateError
        } = await activeSupabase
            .from('clhl_profiles')
            .update(profilePayload)
            .eq('id', profileId);

        if (updateError) {
            console.error('Error updating profile:', updateError);
            alert('Failed to save profile data.');
            return;
        }
    } else {
        const {
            data: newProfile,
            error: insertError
        } = await activeSupabase
            .from('clhl_profiles')
            .insert([profilePayload])
            .select('id')
            .single();

        if (insertError) {
            console.error('Error inserting profile:', insertError);
            alert('Failed to create profile data.');
            return;
        }
        profileId = newProfile.id;
    }

    // 1. Save Milestones
    await activeSupabase
        .from('clhl_milestones')
        .delete()
        .eq('profile_id', profileId);

    const milestoneRows = document.querySelectorAll('#milestoneBody tr');
    const milestonesPayload = Array.from(milestoneRows).map((row, index) => ({
        profile_id: profileId,

        milestone_name: row.querySelector('.milestone-name')?.value || '',

        milestone_date: row.querySelector('.milestone-date')?.value || null,

        milestone_pct: parseFloat(row.querySelector('.milestone-pct')?.value) || 0,

        own_contribution: parseFloat(
            row.querySelector('.milestone-own-contribution')?.value
        ) || 0,

        loan_amount: parseFloat(row.querySelector('.milestone-loan-amount')?.value) || 0,
        loan_amount_manual: row.querySelector('.milestone-loan-amount')?.dataset.manual === 'true',
        is_part_of_loan: row.querySelector('.part-of-loan-check')?.checked ?? true,

        sort_order: index
    }));

    if (milestonesPayload.length > 0) {
        const {
            error: insertMilestonesError
        } = await activeSupabase
            .from('clhl_milestones')
            .insert(milestonesPayload);

        if (insertMilestonesError) {
            console.error('Error inserting milestones:', insertMilestonesError);
            alert('Failed to save milestones data.');
            return;
        }
    }

    // 2. Save Extra Charges
    await activeSupabase
        .from('clhl_extra_charges')
        .delete()
        .eq('profile_id', profileId);

    const chargeRows = document.querySelectorAll('#extraChargesContainer .extra-charge-card');
    const chargesPayload = Array.from(chargeRows).map((row, index) => ({
        profile_id: profileId,

        charge_name: row.querySelector('.charge-name')?.value || '',
        charge_amount: parseFloat(row.querySelector('.charge-amount')?.value) || 0,

        gst_treatment: row.querySelector('.extra-charge-gst-select')?.value || 'same',

        custom_gst_rate: row.querySelector('.extra-charge-gst-select')?.value === 'custom' ?
            (parseFloat(row.querySelector('.extra-charge-custom-gst')?.value) || 0) :
            null,

        is_part_of_loan: row.querySelector('.charge-part-of-loan')?.checked ?? true,

        add_to_cost: true,
        sort_order: index,
        updated_at: new Date().toISOString()
    })).filter(c => c.charge_name || c.charge_amount > 0);

    if (chargesPayload.length > 0) {
        const {
            error: chargeError
        } = await activeSupabase
            .from('clhl_extra_charges')
            .insert(chargesPayload);

        if (chargeError) {
            console.error('Error saving extra charges:', chargeError);
        }
    }

    // 3. Save Custom Planned EMIs (Read directly from the visible table inputs)
    await activeSupabase
        .from('clhl_planned_emis')
        .delete()
        .eq('profile_id', profileId);

    const plannedEmisPayload = [];
    const rows = document.querySelectorAll('#loanPlanBody tr');

    rows.forEach(row => {
        const mIdx = parseInt(row.dataset.month, 10);
        const inputEl = row.querySelector('.planned-emi-input');

        if (!isNaN(mIdx) && inputEl) {
            const val = inputEl.value.trim();
            // Save whatever the user entered, or 0 if empty/cleared
            plannedEmisPayload.push({
                profile_id: profileId,
                month_index: mIdx,
                planned_emi: val === "" ? 0 : parseFloat(val) || 0,
                updated_at: new Date().toISOString()
            });
        }
    });

    if (plannedEmisPayload.length > 0) {
        const {
            error: emiError
        } = await activeSupabase
            .from('clhl_planned_emis')
            .insert(plannedEmisPayload);

        if (emiError) {
            console.error('Error saving planned EMIs:', emiError);
        }
    }
    // 4. Save Actual Transaction Ledger Rows (CORRECTLY PLACED HERE)
    await activeSupabase
        .from('clhl_actual_transactions')
        .delete()
        .eq('profile_id', profileId);

    const transactionRows = document.querySelectorAll('#transactionBody tr');
    const transactionsPayload = Array.from(transactionRows).map((row, index) => ({
        profile_id: profileId,
        trans_date: row.querySelector('.trans-date')?.value || null,
        trans_type: row.querySelector('.trans-type')?.value || 'EMI payment',
        interest_rate: parseFloat(row.querySelector('.trans-rate')?.value) || 0,
        amount: parseFloat(row.querySelector('.trans-amount')?.value) || 0,
        sort_order: index,
        updated_at: new Date().toISOString()
    })).filter(t => t.trans_date || t.amount > 0);

    if (transactionsPayload.length > 0) {
        const {
            error: transError
        } = await activeSupabase
            .from('clhl_actual_transactions')
            .insert(transactionsPayload);

        if (transError) {
            console.error('Error saving actual transactions:', transError);
        }
    }
    alert('Calculator progress successfully saved! 🚀');
}
async function saveProfileToSupabase(userId) {
    const supabaseClient = window.supabaseClient || window.supabase;
    if (!supabaseClient) {
        console.error("Supabase client not initialized.");
        return;
    }

    try {
        const {
            data,
            error
        } = await supabaseClient
            .from('profiles')
            .upsert({
                id: userId,
                updated_at: new Date()
            });

        if (error) throw error;
        return data;
    } catch (err) {
        console.error("Error saving profile:", err.message);
    }
}

async function loadCalculatorDataFromSupabase() {

    const activeSupabase = window.supabaseClient || window.supabase;
    if (!activeSupabase) {
        console.error("TRACE ERROR: Supabase client not found.");
        hideLoader();
        return;
    }

    const {
        data: {
            user
        },
        error: userError
    } = await activeSupabase.auth.getUser();

    if (userError) {
        console.error("TRACE ERROR: User auth error:", userError);
        hideLoader();
        return;
    }

    if (!user) {
        hideLoader();
        return;
    }

    const {
        data: profiles,
        error: profileError
    } = await activeSupabase
        .from('clhl_profiles')
        .select('*')
        .eq('user_id', user.id)
        .limit(1);

    if (profileError) {
        console.error("TRACE ERROR fetching profiles:", profileError);
        hideLoader();
        return;
    }

    if (!profiles || profiles.length === 0) {
        hideLoader();
        return;
    }
    const profile = profiles[0];

    // Restore Reduction Type Toggle state from Supabase
    if (profile.reduction_type) {
        const radio = document.querySelector(`input[name="partPaymentStrategy"][value="${profile.reduction_type}"]`);
        if (radio) radio.checked = true;
    }

    const setValue = (id, val) => {
        const el = document.getElementById(id);
        if (el && val !== null && val !== undefined) el.value = val;
    };

    const basicCostInput = document.getElementById('basicCost');

    if (basicCostInput) {
        const hasSavedManualCost =
            profile.property_price_method === 'manual' &&
            profile.basic_cost !== null &&
            profile.basic_cost !== undefined;

        basicCostInput.dataset.manual = hasSavedManualCost ?
            'true' :
            'false';

        if (hasSavedManualCost) {
            basicCostInput.value = profile.basic_cost;
        }
    }
    setValue('superArea', profile.super_area);
    setValue('carpetArea', profile.carpet_area);
    setValue('pricePerSqft', profile.price_per_sqft);
    setValue('loanAmount', profile.loan_amount);
    setValue('interestRate', profile.interest_rate);
    setValue('tenureYears', profile.tenure_years);
    setValue('loanStartDate', profile.loan_start_date);
    setValue('emiStartDate', profile.emi_start_date);
    setValue('customMoroMonths', profile.custom_moro_months);
    setValue('gstRateInput', profile.gst_rate);

    // Restore Metro Toggle state from Supabase
    const metroToggle = document.getElementById('isMetroToggle');
    if (metroToggle && profile.is_metro !== null && profile.is_metro !== undefined) {
        metroToggle.checked = profile.is_metro;
    }
    // Restore GST rate and normalize the manual override status.
    const gstRateInput = document.getElementById('gstRateInput');

    if (gstRateInput) {
        const savedRate = Number(gstRateInput.value);
        const suggestedRate = getSuggestedGSTRate();

        const isDifferent =
            Number.isFinite(savedRate) &&
            Math.abs(savedRate - suggestedRate) >= 0.000001;

        const isManual =
            profile.gst_manual_override === true && isDifferent;

        gstRateInput.dataset.manual = isManual ? 'true' : 'false';

        if (!isManual) {
            gstRateInput.value = suggestedRate;
        }

        updateGSTOverrideUI();
    }

    if (profile.moro_type) {
        const radio = document.querySelector(`input[name="moroType"][value="${profile.moro_type}"]`);
        if (radio) {
            radio.checked = true;
            handleMoratoriumUI();
        }
    }
    const loanInput = document.getElementById('loanAmount');
    if (loanInput && profile.loan_amount !== null && profile.loan_amount !== undefined) {
        loanInput.dataset.manual = 'true';
        loanInput.value = profile.loan_amount;
    }

    // 1. Load Extra Charges
    const {
        data: charges,
        error: chargeError
    } = await activeSupabase
        .from('clhl_extra_charges')
        .select('*')
        .eq('profile_id', profile.id)
        .order('sort_order', {
            ascending: true
        });

    if (!chargeError && charges && charges.length > 0) {
        const container = document.getElementById('extraChargesContainer');
        if (container) {
            container.innerHTML = '';
            charges.forEach(c => {
                const row = createRow(
                    c.charge_name,
                    c.charge_amount,
                    false,
                    c.gst_treatment ?? 'same',
                    c.custom_gst_rate ?? '',
                    c.is_part_of_loan ?? true
                );

                container.appendChild(row);
            });
        }
    }
    refreshExtraChargeDisplays();
    // 2. Load Milestones
    const {
        data: milestones,
        error: milestoneError
    } = await activeSupabase
        .from('clhl_milestones')
        .select('*')
        .eq('profile_id', profile.id)
        .order('sort_order', {
            ascending: true
        });

    if (milestoneError) {
        console.error("TRACE ERROR fetching milestones:", milestoneError);
    } else if (milestones && milestones.length > 0) {
        const milestoneBody = document.getElementById('milestoneBody');
        if (milestoneBody) {
            milestoneBody.innerHTML = '';
            milestones.forEach(m => {
                createMilestoneRow(
                    m.milestone_name,
                    m.milestone_date,
                    m.milestone_pct,
                    m.loan_amount,
                    m.is_part_of_loan,
                    m.own_contribution ?? 0,
                    m.loan_amount_manual ?? false
                );
            });
        }
    }

    // 3. Load Custom Planned EMIs
    const {
        data: savedEmis,
        error: emiError
    } = await activeSupabase
        .from('clhl_planned_emis')
        .select('*')
        .eq('profile_id', profile.id);

    if (!emiError && savedEmis && savedEmis.length > 0) {
        const emiMap = {};
        savedEmis.forEach(item => {
            emiMap[item.month_index] = item.planned_emi;
        });
        window.loadedPlannedEmis = emiMap;
    } else {
        window.loadedPlannedEmis = {};
    }

    // 4. Load Actual Transaction Ledger Rows
    const {
        data: savedTransactions,
        error: transLoadError
    } = await activeSupabase
        .from('clhl_actual_transactions')
        .select('*')
        .eq('profile_id', profile.id)
        .order('sort_order', {
            ascending: true
        });

    if (!transLoadError && savedTransactions && savedTransactions.length > 0) {
        const tableBody = document.getElementById('transactionBody');
        if (tableBody) {
            tableBody.innerHTML = '';
            savedTransactions.forEach(t => {
                addRow(t.trans_date, t.trans_type, t.interest_rate, t.amount, true);
            });
        }
    }

    updateBasicCost();

    document
        .querySelectorAll('#milestoneBody .milestone-pct')
        .forEach(el => {
            el.dispatchEvent(new Event('input'));
        });
    runCalculation();
    runActualLedgerCalculation();
    hideLoader();
    if (typeof syncSupabaseLoadedIntoActiveProperty === 'function') {
        syncSupabaseLoadedIntoActiveProperty();
    }
    if (typeof saveStateToUndoStack === 'function') {
        saveStateToUndoStack();
    }
}

function hideLoader() {
    const loaders = document.querySelectorAll('#loadingScreen, #appLoader, .loading-overlay');
    loaders.forEach(loader => {
        loader.style.display = 'none';
    });

}
// --- MULTI-PROPERTY INDEPENDENT TRACKER ---
const CLHL_MULTI_STORAGE_KEY = 'clhl_multi_properties_v1';
let clhlPropertiesState = {
    activeId: 'prop_1',
    counter: 1,
    items: {}
};
let isHydratingProperty = false;

function persistActivePropertySnapshot() {
    if (isHydratingProperty) return;
    if (!clhlPropertiesState.activeId) return;
    clhlPropertiesState.items[clhlPropertiesState.activeId] =
        captureCurrentPropertySnapshot(clhlPropertiesState.activeId);
    persistMultiPropertyLocal();
}

function syncSupabaseLoadedIntoActiveProperty() {
    const activeId = clhlPropertiesState.activeId || 'prop_1';
    const existingName = clhlPropertiesState.items[activeId]?.name || 'Property 1';
    clhlPropertiesState.activeId = activeId;
    clhlPropertiesState.items[activeId] =
        captureCurrentPropertySnapshot(activeId, existingName);
    persistMultiPropertyLocal();
    renderPropertyTabs();
}

function captureCurrentPropertySnapshot(propId, customName) {
    const existing = clhlPropertiesState.items[propId] || {};
    const moroChecked = document.querySelector('input[name="moroType"]:checked')?.value || 'milestone';
    const strategyChecked = document.querySelector('input[name="partPaymentStrategy"]:checked')?.value || 'tenure';

    const extraCharges = Array.from(document.querySelectorAll('#extraChargesContainer .extra-charge-card')).map(row => ({
        name: row.querySelector('.charge-name')?.value || '',
        amount: row.querySelector('.charge-amount')?.value || '',
        gstTreatment: row.querySelector('.extra-charge-gst-select')?.value || 'same',
        customGstRate: row.querySelector('.extra-charge-custom-gst')?.value || '',
        isPartOfLoan: row.querySelector('.charge-part-of-loan')?.checked ?? true
    }));

    const milestones = Array.from(document.querySelectorAll('#milestoneBody tr')).map(row => ({
        name: row.querySelector('.milestone-name')?.value || '',
        date: row.querySelector('.milestone-date')?.value || '',
        pct: row.querySelector('.milestone-pct')?.value || '',
        ownContribution: row.querySelector('.milestone-own-contribution')?.value || '0',
        loanAmount: row.querySelector('.milestone-loan-amount')?.value || '',
        isPartOfLoan: row.querySelector('.part-of-loan-check')?.checked ?? true,
        isManual: row.querySelector('.milestone-loan-amount')?.dataset.manual === 'true'
    }));

    const transactions = Array.from(document.querySelectorAll('#transactionBody tr')).map(row => ({
        date: row.querySelector('.trans-date')?.value || '',
        transType: row.querySelector('.trans-type')?.value || 'EMI payment',
        rate: row.querySelector('.trans-rate')?.value || '',
        amount: row.querySelector('.trans-amount')?.value || ''
    }));

    return {
        id: propId,
        name: customName || existing.name || 'Property 1',
        supabaseProfileId: existing.supabaseProfileId || null,
        fields: {
            superArea: document.getElementById('superArea')?.value ?? '',
            carpetArea: document.getElementById('carpetArea')?.value ?? '',
            pricePerSqft: document.getElementById('pricePerSqft')?.value ?? '',
            basicCost: document.getElementById('basicCost')?.value ?? '',
            basicCostManual: document.getElementById('basicCost')?.dataset.manual === 'true',
            isMetro: document.getElementById('isMetroToggle')?.checked ?? false,
            gstRateInput: document.getElementById('gstRateInput')?.value ?? '5',
            gstManual: document.getElementById('gstRateInput')?.dataset.manual === 'true',
            loanAmount: document.getElementById('loanAmount')?.value ?? '',
            loanAmountManual: document.getElementById('loanAmount')?.dataset.manual === 'true',
            interestRate: document.getElementById('interestRate')?.value ?? '',
            tenureYears: document.getElementById('tenureYears')?.value ?? '',
            loanStartDate: document.getElementById('loanStartDate')?.value ?? '',
            emiStartDate: document.getElementById('emiStartDate')?.value ?? '',
            moroType: moroChecked,
            customMoroMonths: document.getElementById('customMoroMonths')?.value ?? '',
            partPaymentStrategy: strategyChecked
        },
        extraCharges,
        milestones,
        transactions,
        plannedEmis: { ...(window.loadedPlannedEmis || {}) }
    };
}

function applyPropertySnapshotToDOM(prop) {
    if (!prop) return;
    isHydratingProperty = true;

    try {
        const f = prop.fields || {};
        const setVal = (id, v) => {
            const el = document.getElementById(id);
            if (el) el.value = v ?? '';
        };

        setVal('superArea', f.superArea);
        setVal('carpetArea', f.carpetArea);
        setVal('pricePerSqft', f.pricePerSqft);

        const basicEl = document.getElementById('basicCost');
        if (basicEl) {
            basicEl.dataset.manual = f.basicCostManual ? 'true' : 'false';
            basicEl.value = f.basicCost ?? '';
        }

        const metroEl = document.getElementById('isMetroToggle');
        if (metroEl) metroEl.checked = Boolean(f.isMetro);

        const gstEl = document.getElementById('gstRateInput');
        if (gstEl) {
            gstEl.dataset.manual = f.gstManual ? 'true' : 'false';
            gstEl.value = f.gstRateInput ?? '5';
        }

        const loanEl = document.getElementById('loanAmount');
        if (loanEl) {
            loanEl.dataset.manual = f.loanAmountManual ? 'true' : 'false';
            loanEl.value = f.loanAmount ?? '';
        }

        setVal('interestRate', f.interestRate);
        setVal('tenureYears', f.tenureYears);
        setVal('loanStartDate', f.loanStartDate);
        setVal('emiStartDate', f.emiStartDate);
        setVal('customMoroMonths', f.customMoroMonths);

        if (f.moroType) {
            const mRadio = document.querySelector(`input[name="moroType"][value="${f.moroType}"]`);
            if (mRadio) mRadio.checked = true;
        }
        if (f.partPaymentStrategy) {
            const pRadio = document.querySelector(`input[name="partPaymentStrategy"][value="${f.partPaymentStrategy}"]`);
            if (pRadio) pRadio.checked = true;
        }

        const chargesContainer = document.getElementById('extraChargesContainer');
        if (chargesContainer) {
            chargesContainer.innerHTML = '';
            (prop.extraCharges || []).forEach(c => {
                chargesContainer.appendChild(
                    createRow(c.name, c.amount, false, c.gstTreatment, c.customGstRate, c.isPartOfLoan)
                );
            });
        }

        const milestoneBody = document.getElementById('milestoneBody');
        if (milestoneBody) {
            milestoneBody.innerHTML = '';
            (prop.milestones || []).forEach(m => {
                createMilestoneRow(
                    m.name, m.date, m.pct, m.loanAmount,
                    m.isPartOfLoan, m.ownContribution, m.isManual
                );
            });
        }

        const txBody = document.getElementById('transactionBody');
        if (txBody) {
            txBody.innerHTML = '';
            (prop.transactions || []).forEach(t => {
                addRow(t.date, t.transType, t.rate, t.amount, true);
            });
        }

        window.loadedPlannedEmis = { ...(prop.plannedEmis || {}) };
        undoStack = [];
        lockedFullEmi = 0;
        fullEmiLockedMonth = null;
        window.baselineLockedEmi = undefined;
        updateUndoButtonUI();

        const planBody = document.getElementById('loanPlanBody');
        if (planBody) planBody.innerHTML = '';

        if (typeof handleMoratoriumUI === 'function') handleMoratoriumUI();
        updateBasicCostOverrideUI();
        updateGSTOverrideUI();
        calculateTotalPropertyCost();
        refreshExtraChargeDisplays();
        runActualLedgerCalculation();
        runCalculation();
    } finally {
        isHydratingProperty = false;
    }
}

function persistMultiPropertyLocal() {
    try {
        localStorage.setItem(CLHL_MULTI_STORAGE_KEY, JSON.stringify(clhlPropertiesState));
    } catch (e) {
        console.warn('Could not persist multi-property state locally:', e);
    }
}

function renderPropertyTabs() {
    const scrollEl = document.getElementById('propertyTabsScroll');
    if (!scrollEl) return;

    scrollEl.innerHTML = '';
    const orderedIds = Object.keys(clhlPropertiesState.items);

    orderedIds.forEach(propId => {
        const prop = clhlPropertiesState.items[propId];
        const tabBtn = document.createElement('div');
        tabBtn.className = `clhl-prop-tab ${propId === clhlPropertiesState.activeId ? 'is-active' : ''}`;
        tabBtn.setAttribute('role', 'tab');
        tabBtn.setAttribute('aria-selected', String(propId === clhlPropertiesState.activeId));

        const labelSpan = document.createElement('span');
        labelSpan.textContent = prop.name;
        labelSpan.addEventListener('click', () => switchToProperty(propId));

        const renameBtn = document.createElement('button');
        renameBtn.type = 'button';
        renameBtn.className = 'clhl-prop-tab-rename';
        renameBtn.title = 'Rename property';
        renameBtn.textContent = '✎';
        renameBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            const updated = prompt('Enter property name:', prop.name);
            if (updated && updated.trim()) {
                prop.name = updated.trim();
                persistMultiPropertyLocal();
                renderPropertyTabs();
            }
        });

        tabBtn.appendChild(labelSpan);
        tabBtn.appendChild(renameBtn);

        if (orderedIds.length > 1) {
            const closeBtn = document.createElement('button');
            closeBtn.type = 'button';
            closeBtn.className = 'clhl-prop-tab-close';
            closeBtn.title = 'Remove property';
            closeBtn.textContent = '×';
            closeBtn.addEventListener('click', (e) => {
                e.stopPropagation();
                if (!confirm(`Remove "${prop.name}"?`)) return;
                delete clhlPropertiesState.items[propId];
                if (clhlPropertiesState.activeId === propId) {
                    const nextId = Object.keys(clhlPropertiesState.items)[0];
                    clhlPropertiesState.activeId = nextId;
                    applyPropertySnapshotToDOM(clhlPropertiesState.items[nextId]);
                }
                persistMultiPropertyLocal();
                renderPropertyTabs();
            });
            tabBtn.appendChild(closeBtn);
        }

        scrollEl.appendChild(tabBtn);
    });
}

function switchToProperty(targetId) {
    if (!targetId || targetId === clhlPropertiesState.activeId) return;
    if (isHydratingProperty) return;

    const currentId = clhlPropertiesState.activeId;
    clhlPropertiesState.items[currentId] = captureCurrentPropertySnapshot(currentId);

    clhlPropertiesState.activeId = targetId;
    persistMultiPropertyLocal();
    renderPropertyTabs();
    applyPropertySnapshotToDOM(clhlPropertiesState.items[targetId]);
}

function addNewPropertyTab() {
    const currentId = clhlPropertiesState.activeId;
    clhlPropertiesState.items[currentId] = captureCurrentPropertySnapshot(currentId);

    clhlPropertiesState.counter += 1;
    const newId = `prop_${Date.now()}_${clhlPropertiesState.counter}`;
    const defaultName = `Property ${Object.keys(clhlPropertiesState.items).length + 1}`;

    clhlPropertiesState.items[newId] = {
        id: newId,
        name: defaultName,
        supabaseProfileId: null,
        fields: {
            gstRateInput: '5',
            moroType: 'milestone',
            partPaymentStrategy: 'tenure'
        },
        extraCharges: [],
        milestones: [],
        transactions: [],
        plannedEmis: {}
    };

    clhlPropertiesState.activeId = newId;
    persistMultiPropertyLocal();
    renderPropertyTabs();
    applyPropertySnapshotToDOM(clhlPropertiesState.items[newId]);
}

function initMultiPropertyManager() {
    try {
        const raw = localStorage.getItem(CLHL_MULTI_STORAGE_KEY);
        if (raw) {
            const parsed = JSON.parse(raw);
            if (parsed && parsed.items && Object.keys(parsed.items).length > 0) {
                clhlPropertiesState = parsed;
                renderPropertyTabs();
                applyPropertySnapshotToDOM(clhlPropertiesState.items[clhlPropertiesState.activeId]);
            }
        }
    } catch (e) {
        console.warn('Could not load saved multi-property state:', e);
    }

    if (!clhlPropertiesState.items || Object.keys(clhlPropertiesState.items).length === 0) {
        clhlPropertiesState.items.prop_1 = captureCurrentPropertySnapshot('prop_1', 'Property 1');
        clhlPropertiesState.activeId = 'prop_1';
        persistMultiPropertyLocal();
    }

    renderPropertyTabs();

    document.getElementById('addPropertyTabBtn')?.addEventListener('click', addNewPropertyTab);

    const scrollTrack = document.getElementById('propertyTabsScroll');
    document.getElementById('scrollPropsLeftBtn')?.addEventListener('click', () => {
        scrollTrack?.scrollBy({ left: -240, behavior: 'smooth' });
    });
    document.getElementById('scrollPropsRightBtn')?.addEventListener('click', () => {
        scrollTrack?.scrollBy({ left: 240, behavior: 'smooth' });
    });

    ['input', 'change'].forEach(evtName => {
        document.addEventListener(evtName, (e) => {
            if (isHydratingProperty) return;
            if (e.target && e.target.matches('input, select, textarea')) {
                persistActivePropertySnapshot();
            }
        });
    });
}

document.addEventListener('DOMContentLoaded', () => {
    setTimeout(initMultiPropertyManager, 150);
});
