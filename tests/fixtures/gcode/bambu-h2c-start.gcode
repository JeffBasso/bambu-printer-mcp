; HEADER_BLOCK_START
; total layer number: 160
; HEADER_BLOCK_END
; CONFIG_BLOCK_START
; nozzle_temperature = 250
; nozzle_temperature_initial_layer = 245
; CONFIG_BLOCK_END
; EXECUTABLE_BLOCK_START
;===== machine: H2C =========================
;===== date: 20260608 =====================
M620 M ;enable remap
M620 T0 ;print tmpr
T1000
M104 S0
T1001
M104 S245 T1
M620 S0A H1 ; switch material if AMS exist
T0 H1
M621 S0A
M104 S245
M109 S140 A
M109 S245
; MACHINE_START_GCODE_END
; CHANGE_LAYER
; layer num/total_layer_count: 1/160
G1 X119.321 Y7.507 E.4 F1800
