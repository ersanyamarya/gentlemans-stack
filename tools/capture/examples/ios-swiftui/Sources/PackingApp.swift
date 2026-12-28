import SwiftUI

struct Item: Identifiable {
	let id: String
	let name: String
	var packed: Bool
}

@main
struct PackingApp: App {
	var body: some Scene {
		WindowGroup { TripView() }
	}
}

/// Screen 1: the trip, its weather and what to pack.
struct TripView: View {
	@State private var forecast = "Loading…"
	@State private var items = [
		Item(id: "passport", name: "Passport", packed: true),
		Item(id: "camera", name: "Camera", packed: true),
		Item(id: "raincoat", name: "Rain jacket", packed: false),
		Item(id: "charger", name: "Phone charger", packed: false),
	]
	private let service = makeForecastService()

	var body: some View {
		NavigationStack {
			List {
				Section("Weather in Lisbon") {
					Label(forecast, systemImage: "sun.max").accessibilityIdentifier("forecast")
				}
				Section("To pack") {
					ForEach($items) { $item in
						Button {
							item.packed.toggle()
						} label: {
							Label(item.name, systemImage: item.packed ? "checkmark.circle.fill" : "circle")
						}
						.foregroundStyle(.primary)
						.accessibilityIdentifier("item-\(item.id)")
					}
				}
			}
			.navigationTitle("Weekend trip")
			.toolbar {
				NavigationLink("Add") {
					AddItemView { name in items.append(Item(id: name.lowercased(), name: name, packed: false)) }
				}
				.accessibilityIdentifier("add")
			}
			.task { forecast = (try? await service.forecast(city: "Lisbon")) ?? "No forecast" }
		}
	}
}

/// Screen 2: a new thing to pack.
struct AddItemView: View {
	let save: (String) -> Void
	@State private var name = ""
	@Environment(\.dismiss) private var dismiss

	var body: some View {
		Form {
			TextField("Item name", text: $name).accessibilityIdentifier("name")
			Button("Save item") {
				save(name)
				dismiss()
			}
			.disabled(name.isEmpty)
			.accessibilityIdentifier("save")
		}
		.navigationTitle("Add item")
	}
}
