import AsyncStorage from "@react-native-async-storage/async-storage";
import { CameraView, useCameraPermissions } from "expo-camera";
import { useEffect, useState } from "react";
import {
  Alert,
  Linking,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View
} from "react-native";

export default function App() {
  // --- Core state ---
  const [currentAmount, setCurrentAmount] = useState("");
  const [label, setLabel] = useState("");
  const [entries, setEntries] = useState([]);
  const [merchant, setMerchant] = useState(null);
  const [showScanner, setShowScanner] = useState(false);
  const [scanned, setScanned] = useState(false);
  const [permission, requestPermission] = useCameraPermissions();

  // --- Split mode state ---
  const [splitMode, setSplitMode] = useState(false);
  const [people, setPeople] = useState([]);
  const [newPerson, setNewPerson] = useState("");
  const [selectedPeople, setSelectedPeople] = useState([]);
  const [showSummary, setShowSummary] = useState(false);

  // --- History state ---
  const [history, setHistory] = useState([]);
  const [showHistory, setShowHistory] = useState(false);

  // --- Total ---
  const total = entries.reduce((sum, e) => sum + e.amount, 0);

  // ─────────────────────────────────────────
  // LOAD HISTORY ON APP START
  // ─────────────────────────────────────────

  useEffect(() => {
    loadHistory();
  }, []);

  const loadHistory = async () => {
    try {
      const stored = await AsyncStorage.getItem("tab_history");
      if (stored) setHistory(JSON.parse(stored));
    } catch (e) {
      console.log("Error loading history", e);
    }
  };

  const saveToHistory = async (tabData) => {
    try {
      const newEntry = {
        id: Date.now().toString(),
        date: new Date().toLocaleString("en-IN"),
        merchant: tabData.merchant,
        entries: tabData.entries,
        total: tabData.total,
        splitMode: tabData.splitMode,
        people: tabData.people,
      };
      const updated = [newEntry, ...history];
      setHistory(updated);
      await AsyncStorage.setItem("tab_history", JSON.stringify(updated));
    } catch (e) {
      console.log("Error saving history", e);
    }
  };

  const clearHistory = async () => {
    Alert.alert("Clear history?", "This will delete all past tabs.", [
      { text: "Cancel" },
      {
        text: "Clear",
        onPress: async () => {
          setHistory([]);
          await AsyncStorage.removeItem("tab_history");
        },
      },
    ]);
  };

  // ─────────────────────────────────────────
  // PEOPLE MANAGEMENT
  // ─────────────────────────────────────────

  const addPerson = () => {
    const name = newPerson.trim();
    if (!name) return;
    if (people.includes(name)) {
      Alert.alert("Already added", `${name} is already in the list`);
      return;
    }
    setPeople([...people, name]);
    setNewPerson("");
  };

  const removePerson = (name) => {
    setPeople(people.filter((p) => p !== name));
    setSelectedPeople(selectedPeople.filter((p) => p !== name));
    setEntries(
      entries.filter(
        (e) => !(e.assignedTo.length === 1 && e.assignedTo[0] === name),
      ),
    );
  };

  const togglePersonSelection = (name) => {
    if (selectedPeople.includes(name)) {
      setSelectedPeople(selectedPeople.filter((p) => p !== name));
    } else {
      setSelectedPeople([...selectedPeople, name]);
    }
  };

  // ─────────────────────────────────────────
  // ENTRY MANAGEMENT
  // ─────────────────────────────────────────

  const addEntry = () => {
    const amount = parseFloat(currentAmount);
    if (isNaN(amount) || amount <= 0) {
      Alert.alert("Invalid amount", "Please enter a valid amount");
      return;
    }
    if (splitMode && selectedPeople.length === 0) {
      Alert.alert("No one selected", "Please select who this item is for");
      return;
    }
    const newEntry = {
      id: Date.now().toString(),
      label: label.trim() || "Item",
      amount: amount,
      assignedTo: splitMode ? [...selectedPeople] : [],
    };
    setEntries([...entries, newEntry]);
    setCurrentAmount("");
    setLabel("");
    setSelectedPeople([]);
  };

  const deleteEntry = (id) => {
    setEntries(entries.filter((e) => e.id !== id));
  };

  const clearAll = () => {
    Alert.alert("Clear all?", "This will reset the entire tab.", [
      { text: "Cancel" },
      {
        text: "Clear",
        onPress: () => {
          setEntries([]);
          setMerchant(null);
          setScanned(false);
          setPeople([]);
          setSelectedPeople([]);
          setShowSummary(false);
        },
      },
    ]);
  };

  // ─────────────────────────────────────────
  // SPLIT CALCULATION
  // ─────────────────────────────────────────

  const calculateSplit = () => {
    const breakdown = {};
    people.forEach((p) => (breakdown[p] = 0));
    entries.forEach((entry) => {
      if (entry.assignedTo.length === 0) {
        const share = entry.amount / people.length;
        people.forEach((p) => (breakdown[p] += share));
      } else {
        const share = entry.amount / entry.assignedTo.length;
        entry.assignedTo.forEach((p) => {
          if (breakdown[p] !== undefined) breakdown[p] += share;
        });
      }
    });
    return breakdown;
  };

  // ─────────────────────────────────────────
  // QR SCANNER
  // ─────────────────────────────────────────

  const openScanner = async () => {
    if (!permission?.granted) {
      const result = await requestPermission();
      if (!result.granted) {
        Alert.alert("Camera permission needed", "Please allow camera access");
        return;
      }
    }
    setScanned(false);
    setShowScanner(true);
  };

  const handleQRScan = ({ data }) => {
    if (!data || scanned) return;
    setScanned(true);
    if (data.startsWith("upi://")) {
      const params = new URLSearchParams(data.split("?")[1]);
      const pa = params.get("pa");
      const pn = params.get("pn");
      if (pa) {
        setMerchant({ pa, pn: pn || pa });
        setShowScanner(false);
        Alert.alert("Merchant scanned ✓", `Paying to: ${pn || pa}`);
      } else {
        Alert.alert("Invalid QR", "Not a UPI QR code");
        setScanned(false);
      }
    } else {
      Alert.alert("Invalid QR", "Please scan a UPI merchant QR code");
      setScanned(false);
    }
  };

  // ─────────────────────────────────────────
  // PAY
  // ─────────────────────────────────────────

  const payNow = async (amount) => {
    if (!merchant) {
      Alert.alert(
        "No merchant scanned",
        "Please scan the merchant QR code first",
      );
      return;
    }
    await saveToHistory({ merchant, entries, total, splitMode, people });
    const upiUrl = `upi://pay?pa=${merchant.pa}&pn=${merchant.pn}&am=${amount.toFixed(2)}&cu=INR`;
    Linking.openURL(upiUrl).catch(() => {
      Alert.alert("No UPI app found", "Please install PhonePe, GPay or Paytm");
    });
  };

  // ─────────────────────────────────────────
  // SCANNER SCREEN
  // ─────────────────────────────────────────

  if (showScanner) {
    return (
      <View style={styles.scannerContainer}>
        <Text style={styles.scannerHeading}>Scan Merchant QR</Text>
        <CameraView
          style={styles.camera}
          facing="back"
          onBarcodeScanned={scanned ? undefined : handleQRScan}
          barcodeScannerSettings={{ barcodeTypes: ["qr"] }}
        />
        <TouchableOpacity
          style={styles.cancelButton}
          onPress={() => setShowScanner(false)}
        >
          <Text style={styles.cancelButtonText}>Cancel</Text>
        </TouchableOpacity>
      </View>
    );
  }

  // ─────────────────────────────────────────
  // HISTORY SCREEN
  // ─────────────────────────────────────────

  if (showHistory) {
    return (
      <ScrollView
        style={styles.container}
        contentContainerStyle={{ paddingBottom: 40 }}
      >
        <View style={styles.historyHeader}>
          <Text style={styles.sectionTitle}>Past Tabs</Text>
          <TouchableOpacity onPress={clearHistory}>
            <Text style={styles.clearHistoryBtn}>Clear All</Text>
          </TouchableOpacity>
        </View>

        {history.length === 0 && (
          <Text style={styles.emptyText}>No past tabs yet.</Text>
        )}

        {history.map((tab) => (
          <View key={tab.id} style={styles.historyCard}>
            <View style={styles.historyCardHeader}>
              <Text style={styles.historyMerchant}>
                {tab.merchant ? tab.merchant.pn : "No merchant"}
              </Text>
              <Text style={styles.historyTotal}>₹{tab.total.toFixed(2)}</Text>
            </View>
            <Text style={styles.historyDate}>{tab.date}</Text>

            {tab.entries.map((e) => (
              <View key={e.id} style={styles.historyItem}>
                <Text style={styles.historyItemLabel}>{e.label}</Text>
                <Text style={styles.historyItemAmount}>
                  ₹{e.amount.toFixed(2)}
                </Text>
              </View>
            ))}
          </View>
        ))}

        <TouchableOpacity
          style={styles.clearButton}
          onPress={() => setShowHistory(false)}
        >
          <Text style={styles.clearButtonText}>← Back to Tab</Text>
        </TouchableOpacity>
      </ScrollView>
    );
  }

  // ─────────────────────────────────────────
  // SPLIT SUMMARY SCREEN
  // ─────────────────────────────────────────

  if (showSummary) {
    const breakdown = calculateSplit();
    return (
      <ScrollView
        style={styles.container}
        contentContainerStyle={{ paddingBottom: 40 }}
      >
        <Text style={styles.sectionTitle}>Split Summary</Text>

        {people.map((person) => (
          <View key={person} style={styles.summaryCard}>
            <View style={styles.summaryHeader}>
              <Text style={styles.summaryName}>{person}</Text>
              <Text style={styles.summaryTotal}>
                ₹{breakdown[person].toFixed(2)}
              </Text>
            </View>
            {entries
              .filter(
                (e) =>
                  e.assignedTo.includes(person) || e.assignedTo.length === 0,
              )
              .map((e) => {
                const share =
                  e.assignedTo.length === 0
                    ? e.amount / people.length
                    : e.amount / e.assignedTo.length;
                return (
                  <View key={e.id} style={styles.summaryItem}>
                    <Text style={styles.summaryItemLabel}>
                      {e.label}
                      {e.assignedTo.length === 0 ? " (shared)" : ""}
                    </Text>
                    <Text style={styles.summaryItemAmount}>
                      ₹{share.toFixed(2)}
                    </Text>
                  </View>
                );
              })}
            <TouchableOpacity
              style={styles.payPersonButton}
              onPress={() => payNow(breakdown[person])}
            >
              <Text style={styles.payPersonButtonText}>
                Pay ₹{breakdown[person].toFixed(2)}
              </Text>
            </TouchableOpacity>
          </View>
        ))}

        <View style={styles.totalRow}>
          <Text style={styles.totalLabel}>Grand Total</Text>
          <Text style={styles.totalAmount}>₹{total.toFixed(2)}</Text>
        </View>

        <TouchableOpacity
          style={styles.clearButton}
          onPress={() => setShowSummary(false)}
        >
          <Text style={styles.clearButtonText}>← Back to Tab</Text>
        </TouchableOpacity>
      </ScrollView>
    );
  }

  // ─────────────────────────────────────────
  // MAIN SCREEN
  // ─────────────────────────────────────────

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={{ paddingBottom: 40 }}
    >
      {/* Header row with history button */}
      <View style={styles.headerRow}>
        <Text style={styles.heading}>Today's Tab</Text>
        <TouchableOpacity
          style={styles.historyButton}
          onPress={() => setShowHistory(true)}
        >
          <Text style={styles.historyButtonText}>History</Text>
        </TouchableOpacity>
      </View>

      {/* Merchant QR */}
      <TouchableOpacity
        style={merchant ? styles.scanButtonSuccess : styles.scanButton}
        onPress={openScanner}
      >
        <Text
          style={
            merchant ? styles.scanButtonTextSuccess : styles.scanButtonText
          }
        >
          {merchant ? `✓ ${merchant.pn}` : "⊙ Scan Merchant QR"}
        </Text>
        {merchant && <Text style={styles.merchantUpiId}>{merchant.pa}</Text>}
      </TouchableOpacity>

      {/* Split Mode Toggle */}
      <View style={styles.splitToggleRow}>
        <Text style={styles.splitToggleLabel}>Split Mode</Text>
        <Switch
          value={splitMode}
          onValueChange={(val) => {
            setSplitMode(val);
            setSelectedPeople([]);
            setShowSummary(false);
          }}
          trackColor={{ false: "#333", true: "#00c853" }}
          thumbColor="#fff"
        />
      </View>

      {/* People Section */}
      {splitMode && (
        <View style={styles.peopleSection}>
          <Text style={styles.sectionTitle}>People</Text>
          <View style={styles.inputRow}>
            <TextInput
              style={[styles.labelInput, { flex: 1 }]}
              placeholder="Add person name"
              placeholderTextColor="#888"
              value={newPerson}
              onChangeText={setNewPerson}
            />
            <TouchableOpacity style={styles.addButton} onPress={addPerson}>
              <Text style={styles.addButtonText}>+</Text>
            </TouchableOpacity>
          </View>
          <View style={styles.peopleRow}>
            {people.map((person) => (
              <View key={person} style={styles.personChip}>
                <Text style={styles.personChipText}>{person}</Text>
                <TouchableOpacity onPress={() => removePerson(person)}>
                  <Text style={styles.personChipDelete}>✕</Text>
                </TouchableOpacity>
              </View>
            ))}
          </View>
        </View>
      )}

      {/* Item Input */}
      <Text style={styles.sectionTitle}>Items</Text>
      <View style={styles.inputRow}>
        <TextInput
          style={styles.labelInput}
          placeholder="Item name"
          placeholderTextColor="#888"
          value={label}
          onChangeText={setLabel}
        />
        <TextInput
          style={styles.amountInput}
          placeholder="₹ Amount"
          placeholderTextColor="#888"
          keyboardType="numeric"
          value={currentAmount}
          onChangeText={setCurrentAmount}
        />
        <TouchableOpacity style={styles.addButton} onPress={addEntry}>
          <Text style={styles.addButtonText}>+</Text>
        </TouchableOpacity>
      </View>

      {/* Person selector */}
      {splitMode && people.length > 0 && (
        <View style={styles.assignSection}>
          <Text style={styles.assignLabel}>Assign to:</Text>
          <View style={styles.peopleRow}>
            {people.map((person) => (
              <TouchableOpacity
                key={person}
                style={
                  selectedPeople.includes(person)
                    ? styles.personSelected
                    : styles.personUnselected
                }
                onPress={() => togglePersonSelection(person)}
              >
                <Text
                  style={
                    selectedPeople.includes(person)
                      ? styles.personSelectedText
                      : styles.personUnselectedText
                  }
                >
                  {person}
                </Text>
              </TouchableOpacity>
            ))}
            <TouchableOpacity
              style={
                selectedPeople.length === people.length
                  ? styles.personSelected
                  : styles.personUnselected
              }
              onPress={() =>
                setSelectedPeople(
                  selectedPeople.length === people.length ? [] : [...people],
                )
              }
            >
              <Text
                style={
                  selectedPeople.length === people.length
                    ? styles.personSelectedText
                    : styles.personUnselectedText
                }
              >
                All
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      )}

      {/* Entries List */}
      {entries.length === 0 ? (
        <Text style={styles.emptyText}>No items yet. Start adding.</Text>
      ) : (
        entries.map((item) => (
          <View key={item.id} style={styles.entryRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.entryLabel}>{item.label}</Text>
              {splitMode && item.assignedTo.length > 0 && (
                <Text style={styles.entryAssigned}>
                  {item.assignedTo.join(", ")}
                </Text>
              )}
              {splitMode && item.assignedTo.length === 0 && (
                <Text style={styles.entryAssigned}>shared by all</Text>
              )}
            </View>
            <Text style={styles.entryAmount}>₹{item.amount.toFixed(2)}</Text>
            <TouchableOpacity onPress={() => deleteEntry(item.id)}>
              <Text style={styles.deleteBtn}>✕</Text>
            </TouchableOpacity>
          </View>
        ))
      )}

      {/* Total */}
      <View style={styles.totalRow}>
        <Text style={styles.totalLabel}>Total</Text>
        <Text style={styles.totalAmount}>₹{total.toFixed(2)}</Text>
      </View>

      {/* Pay / Split buttons */}
      {splitMode && people.length > 0 ? (
        <TouchableOpacity
          style={styles.payButton}
          onPress={() => {
            if (entries.length === 0) {
              Alert.alert("Nothing to split", "Add some items first");
              return;
            }
            setShowSummary(true);
          }}
        >
          <Text style={styles.payButtonText}>View Split Summary</Text>
        </TouchableOpacity>
      ) : (
        <TouchableOpacity
          style={styles.payButton}
          onPress={() => {
            if (entries.length === 0) {
              Alert.alert("Nothing to pay", "Add some items first");
              return;
            }
            payNow(total);
          }}
        >
          <Text style={styles.payButtonText}>Pay ₹{total.toFixed(2)}</Text>
        </TouchableOpacity>
      )}

      <TouchableOpacity style={styles.clearButton} onPress={clearAll}>
        <Text style={styles.clearButtonText}>Clear Tab</Text>
      </TouchableOpacity>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#0f0f0f",
    paddingTop: 20,
    paddingHorizontal: 20,
  },
  headerRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 16,
  },
  heading: {
    fontSize: 24,
    fontWeight: "bold",
    color: "#ffffff",
  },
  historyButton: {
    backgroundColor: "#1e1e1e",
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderWidth: 1,
    borderColor: "#333",
  },
  historyButtonText: {
    color: "#888",
    fontSize: 14,
  },
  historyHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 16,
  },
  clearHistoryBtn: {
    color: "#ff4444",
    fontSize: 14,
  },
  historyCard: {
    backgroundColor: "#1e1e1e",
    borderRadius: 14,
    padding: 16,
    marginBottom: 12,
  },
  historyCardHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 4,
  },
  historyMerchant: {
    color: "#fff",
    fontSize: 16,
    fontWeight: "bold",
  },
  historyTotal: {
    color: "#00c853",
    fontSize: 16,
    fontWeight: "bold",
  },
  historyDate: {
    color: "#555",
    fontSize: 12,
    marginBottom: 10,
  },
  historyItem: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 4,
  },
  historyItemLabel: {
    color: "#888",
    fontSize: 14,
  },
  historyItemAmount: {
    color: "#aaa",
    fontSize: 14,
  },
  scanButton: {
    backgroundColor: "#1a1a2e",
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: "center",
    marginBottom: 16,
    borderWidth: 1,
    borderColor: "#3a3a5c",
  },
  scanButtonText: {
    color: "#7b8cde",
    fontSize: 15,
    fontWeight: "600",
  },
  scanButtonSuccess: {
    backgroundColor: "#0a2e1a",
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: "center",
    marginBottom: 16,
    borderWidth: 1,
    borderColor: "#00c853",
  },
  scanButtonTextSuccess: {
    color: "#00c853",
    fontSize: 15,
    fontWeight: "600",
  },
  merchantUpiId: {
    color: "#555",
    fontSize: 12,
    marginTop: 4,
  },
  splitToggleRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    backgroundColor: "#1e1e1e",
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
    marginBottom: 16,
  },
  splitToggleLabel: {
    color: "#fff",
    fontSize: 15,
    fontWeight: "600",
  },
  peopleSection: {
    marginBottom: 16,
  },
  sectionTitle: {
    color: "#aaa",
    fontSize: 13,
    fontWeight: "600",
    letterSpacing: 1,
    marginBottom: 10,
    textTransform: "uppercase",
  },
  peopleRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginTop: 8,
  },
  personChip: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#1e1e1e",
    borderRadius: 20,
    paddingHorizontal: 12,
    paddingVertical: 6,
    gap: 6,
  },
  personChipText: {
    color: "#fff",
    fontSize: 14,
  },
  personChipDelete: {
    color: "#ff4444",
    fontSize: 13,
  },
  assignSection: {
    marginBottom: 12,
  },
  assignLabel: {
    color: "#888",
    fontSize: 13,
    marginBottom: 6,
  },
  personSelected: {
    backgroundColor: "#00c853",
    borderRadius: 20,
    paddingHorizontal: 14,
    paddingVertical: 6,
  },
  personSelectedText: {
    color: "#fff",
    fontSize: 14,
    fontWeight: "600",
  },
  personUnselected: {
    backgroundColor: "#1e1e1e",
    borderRadius: 20,
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderWidth: 1,
    borderColor: "#333",
  },
  personUnselectedText: {
    color: "#888",
    fontSize: 14,
  },
  inputRow: {
    flexDirection: "row",
    marginBottom: 12,
    gap: 8,
  },
  labelInput: {
    flex: 1,
    backgroundColor: "#1e1e1e",
    color: "#fff",
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 15,
  },
  amountInput: {
    width: 100,
    backgroundColor: "#1e1e1e",
    color: "#fff",
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 15,
  },
  addButton: {
    backgroundColor: "#00c853",
    borderRadius: 10,
    width: 44,
    alignItems: "center",
    justifyContent: "center",
  },
  addButtonText: {
    color: "#fff",
    fontSize: 24,
    fontWeight: "bold",
  },
  emptyText: {
    color: "#555",
    textAlign: "center",
    marginTop: 40,
    marginBottom: 40,
    fontSize: 15,
  },
  entryRow: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#1e1e1e",
    borderRadius: 10,
    padding: 14,
    marginBottom: 8,
  },
  entryLabel: {
    color: "#fff",
    fontSize: 15,
  },
  entryAssigned: {
    color: "#555",
    fontSize: 12,
    marginTop: 2,
  },
  entryAmount: {
    color: "#00c853",
    fontSize: 15,
    fontWeight: "bold",
    marginRight: 12,
  },
  deleteBtn: {
    color: "#ff4444",
    fontSize: 16,
  },
  totalRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingVertical: 16,
    borderTopWidth: 1,
    borderTopColor: "#2a2a2a",
    marginTop: 8,
    marginBottom: 12,
  },
  totalLabel: {
    color: "#aaa",
    fontSize: 18,
  },
  totalAmount: {
    color: "#ffffff",
    fontSize: 22,
    fontWeight: "bold",
  },
  payButton: {
    backgroundColor: "#00c853",
    borderRadius: 14,
    paddingVertical: 16,
    alignItems: "center",
    marginBottom: 10,
  },
  payButtonText: {
    color: "#fff",
    fontSize: 18,
    fontWeight: "bold",
  },
  clearButton: {
    borderRadius: 14,
    paddingVertical: 12,
    alignItems: "center",
    borderWidth: 1,
    borderColor: "#333",
    marginBottom: 20,
  },
  clearButtonText: {
    color: "#888",
    fontSize: 15,
  },
  scannerContainer: {
    flex: 1,
    backgroundColor: "#000",
    paddingTop: 60,
    paddingHorizontal: 20,
  },
  scannerHeading: {
    fontSize: 22,
    fontWeight: "bold",
    color: "#fff",
    marginBottom: 20,
    textAlign: "center",
  },
  camera: {
    flex: 1,
    borderRadius: 16,
    overflow: "hidden",
  },
  cancelButton: {
    marginTop: 20,
    paddingVertical: 14,
    alignItems: "center",
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#333",
    marginBottom: 20,
  },
  cancelButtonText: {
    color: "#888",
    fontSize: 16,
  },
  summaryCard: {
    backgroundColor: "#1e1e1e",
    borderRadius: 14,
    padding: 16,
    marginBottom: 14,
  },
  summaryHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 10,
  },
  summaryName: {
    color: "#fff",
    fontSize: 17,
    fontWeight: "bold",
  },
  summaryTotal: {
    color: "#00c853",
    fontSize: 17,
    fontWeight: "bold",
  },
  summaryItem: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 6,
  },
  summaryItemLabel: {
    color: "#888",
    fontSize: 14,
  },
  summaryItemAmount: {
    color: "#aaa",
    fontSize: 14,
  },
  payPersonButton: {
    backgroundColor: "#00c853",
    borderRadius: 10,
    paddingVertical: 10,
    alignItems: "center",
    marginTop: 12,
  },
  payPersonButtonText: {
    color: "#fff",
    fontSize: 15,
    fontWeight: "600",
  },
});
