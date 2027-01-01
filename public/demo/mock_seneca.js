(() => {
  const STUDENTS = [
    { id: 'stu-1', name: 'García Núñez, María José' },
    { id: 'stu-2', name: 'Morales Vega, Juan Carlos' },
    { id: 'stu-3', name: 'Pérez López, Ana' },
    { id: 'stu-4', name: 'Ruiz Sánchez, Alejandro' },
    { id: 'stu-5', name: 'Serrano Molina, David' },
    { id: 'stu-6', name: 'Fernández Gómez, Pablo Antonio' },
    { id: 'stu-7', name: 'Torres Blanco, Sofía' },
    { id: 'stu-8', name: 'Navarro Gil, Hugo' },
    { id: 'stu-9', name: 'Delgado Ortiz, Carmen' },
  ];

  const modalState = new Map();
  window.__senecaMockEvents = [];

  const eventLog = document.getElementById('event-log');
  const cuadernoTbody = document.getElementById('cuaderno-tbody');
  const evaluacionTbody = document.getElementById('evaluacion-tbody');
  const studentSelect = document.getElementById('selecbuscadoralumnado');
  const modalBackdrop = document.getElementById('seneca-modal-backdrop');
  const criterioInputs = Array.from(document.querySelectorAll('input.notaCriterioModal'));

  function logEvent(studentId, field, type, value) {
    window.__senecaMockEvents.push({ studentId, field, type, value });
    const line = document.createElement('div');
    line.textContent = `[${studentId}] ${field} -> ${type} (${value})`;
    eventLog.appendChild(line);
  }

  function computeLomloe(val) {
    const num = Number(String(val).replace(',', '.'));
    if (!Number.isFinite(num) || val === '') return '';
    if (num < 5) return 'IN';
    if (num < 6) return 'SU';
    if (num < 7) return 'BI';
    if (num < 9) return 'NT';
    return 'SB';
  }

  function syncModalForStudent(studentId) {
    const staleWarning = modalBackdrop.querySelector('[data-notas-seneca-warning="true"]');
    if (staleWarning) staleWarning.remove();
    const saved = modalState.get(studentId) || {};
    criterioInputs.forEach((inp) => {
      inp.value = saved[inp.id] ?? '';
      const niv = document.getElementById(inp.id.replace('X_CRIEVACOMBAS_', 'C_NIVLOMLOE_MODAL_'));
      if (niv) niv.value = computeLomloe(inp.value);
    });
  }

  function openModalForStudent(studentId) {
    studentSelect.value = studentId;
    syncModalForStudent(studentId);
    modalBackdrop.classList.remove('hidden');
  }

  STUDENTS.forEach((stu, idx) => {
    const opt = document.createElement('option');
    opt.value = stu.id;
    opt.textContent = stu.name;
    studentSelect.appendChild(opt);

    const trC = document.createElement('tr');
    trC.dataset.studentId = stu.id;
    trC.innerHTML = `
      <td class="enlaceTabla text-left snc-col-0 cuerpo1 celdaConEnlaces">${stu.name}</td>
      <td class="text-left snc-col-1 cuerpo1">OK</td>
      <td class="text-left snc-col-2 cuerpo1">—</td>
      <td class="text-left snc-col-3 cuerpo1 celdaConEnlaces">
        <button type="button" class="btn btn-sm btn-open-modal" data-student-id="${stu.id}">Calificar</button>
        <span class="saved-badge" data-saved-for="${stu.id}"></span>
      </td>
    `;
    cuadernoTbody.appendChild(trC);

    const trE = document.createElement('tr');
    trE.dataset.studentId = stu.id;
    trE.innerHTML = `
      <td>${idx + 1}</td>
      <td class="seneca-student-name">${stu.name}</td>
      <td><input type="text" data-field="eval1" aria-label="Nota 1ª Ev. ${stu.name}" value="" /></td>
      <td>
        <select data-field="codigo" aria-label="Calificación ${stu.name}">
          <option value=""></option>
          <option value="IN">IN</option>
          <option value="SU">SU</option>
          <option value="BI">BI</option>
          <option value="NT">NT</option>
          <option value="SB">SB</option>
        </select>
      </td>
      <td class="ajax-status" data-dirty="false">Sin cambios</td>
    `;
    evaluacionTbody.appendChild(trE);
  });

  cuadernoTbody.addEventListener('click', (e) => {
    const btn = e.target.closest('.btn-open-modal');
    if (btn) openModalForStudent(btn.dataset.studentId);
  });

  evaluacionTbody.querySelectorAll('tr').forEach((row) => {
    row.querySelectorAll('input, select').forEach((control) => {
      ['input', 'change', 'blur'].forEach((eventName) => {
        control.addEventListener(eventName, () => {
          logEvent(row.dataset.studentId, control.dataset.field, eventName, control.value);
          const statusCell = row.querySelector('.ajax-status');
          if (statusCell && (eventName === 'change' || eventName === 'blur')) {
            statusCell.dataset.dirty = 'true';
            statusCell.textContent = `Modificado (${eventName}: ${control.value})`;
          }
        });
      });
    });
  });

  criterioInputs.forEach((inp) => {
    ['input', 'change', 'blur'].forEach((eventName) => {
      inp.addEventListener(eventName, () => {
        const studentId = studentSelect.value;
        logEvent(studentId, inp.id, eventName, inp.value);
        const niv = document.getElementById(inp.id.replace('X_CRIEVACOMBAS_', 'C_NIVLOMLOE_MODAL_'));
        if (niv) niv.value = computeLomloe(inp.value);
      });
    });
  });

  studentSelect.addEventListener('change', () => {
    syncModalForStudent(studentSelect.value);
  });

  document.querySelector('.btnAlumnoAnterior').addEventListener('click', () => {
    if (studentSelect.selectedIndex > 0) {
      studentSelect.selectedIndex -= 1;
      syncModalForStudent(studentSelect.value);
    }
  });

  document.querySelector('.btnAlumnoSiguiente').addEventListener('click', () => {
    if (studentSelect.selectedIndex < studentSelect.options.length - 1) {
      studentSelect.selectedIndex += 1;
      syncModalForStudent(studentSelect.value);
    }
  });

  document.getElementById('btn-modal-guardar').addEventListener('click', (e) => {
    const btn = e.currentTarget;
    btn.dataset.saveCount = String(Number(btn.dataset.saveCount || '0') + 1);
    const studentId = studentSelect.value;
    const snapshot = {};
    criterioInputs.forEach((inp) => {
      snapshot[inp.id] = inp.value;
    });
    modalState.set(studentId, snapshot);
    const badge = document.querySelector(`[data-saved-for="${studentId}"]`);
    if (badge) badge.textContent = `Guardado (${Object.values(snapshot).join(' / ')})`;
    if (studentSelect.selectedIndex < studentSelect.options.length - 1) {
      studentSelect.selectedIndex += 1;
      syncModalForStudent(studentSelect.value);
    } else {
      modalBackdrop.classList.add('hidden');
    }
  });

  document.getElementById('btn-modal-salir').addEventListener('click', () => {
    modalBackdrop.classList.add('hidden');
  });
  document.getElementById('btn-close-modal').addEventListener('click', () => {
    modalBackdrop.classList.add('hidden');
  });

  document.getElementById('btn-guardar').addEventListener('click', (e) => {
    const btn = e.currentTarget;
    const next = Number(btn.dataset.saveCount || '0') + 1;
    btn.dataset.saveCount = String(next);
    document.getElementById('save-status').textContent = `Guardado manual #${next}`;
  });

  const tabCuaderno = document.getElementById('tab-cuaderno');
  const tabEvaluacion = document.getElementById('tab-evaluacion');
  const viewCuaderno = document.getElementById('view-cuaderno');
  const viewEvaluacion = document.getElementById('view-evaluacion');

  tabCuaderno.addEventListener('click', () => {
    tabCuaderno.classList.add('active');
    tabEvaluacion.classList.remove('active');
    viewCuaderno.classList.remove('hidden');
    viewEvaluacion.classList.add('hidden');
  });

  tabEvaluacion.addEventListener('click', () => {
    tabEvaluacion.classList.add('active');
    tabCuaderno.classList.remove('active');
    viewEvaluacion.classList.remove('hidden');
    viewCuaderno.classList.add('hidden');
  });
})();
